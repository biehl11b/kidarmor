#!/usr/bin/env bash
set -euxo pipefail
# Apple requires apps uploaded from April 28, 2026 to be built with Xcode 26 or later.
XC=$(ls -d /Applications/Xcode_26*.app 2>/dev/null | sort -V | tail -1 || true)
if [ -n "$XC" ]; then sudo xcode-select -s "$XC"; fi
node -v; xcodebuild -version
XV=$(xcodebuild -version 2>/dev/null | awk 'NR==1{print $2}' | cut -d. -f1)  # awk reads all of it, so xcodebuild never hits a closed pipe
if [ "$XV" -lt 26 ]; then echo "Xcode $XV is too old for the App Store (needs 26 or later)"; exit 1; fi
npm install --no-audit --no-fund --legacy-peer-deps $(cat plugins.txt)
npm ls --depth=0 || true
node scripts/patch-speech.mjs
node scripts/prepare-www.mjs
if [ -n "${KA_TEST:-}" ]; then # iPhone test build only: adds the test helper page script
  cp ../tests/ios/ka-test.js www/ka-test.js
  perl -0pi -e 's/<script/<script src="ka-test.js"><\/script><script/' www/index.html
  perl -0pi -e "s/script-src 'self'/script-src 'self' 'unsafe-eval'/" www/index.html
  grep -c 'ka-test.js' www/index.html; grep -o "script-src 'self' 'unsafe-eval'" www/index.html
  # let the test tool see inside the app's web view (test build only)
  node -e 'const f="capacitor.config.json",c=JSON.parse(require("fs").readFileSync(f));c.ios.webContentsDebuggingEnabled=true;require("fs").writeFileSync(f,JSON.stringify(c,null,2))'
fi
[ -d ios ] || npx cap add ios
node scripts/patch-native.mjs ios
# Add the privacy manifest to the Xcode project so it ships inside the app
gem install --user-install xcodeproj --no-document >/dev/null 2>&1 || gem install xcodeproj --no-document
export PATH="$(ruby -e 'print Gem.user_dir')/bin:$PATH"
ruby -e '
  require "xcodeproj"
  p = Xcodeproj::Project.open("ios/App/App.xcodeproj")
  t = p.targets.find { |x| x.name == "App" }
  g = p.main_group["App"]
  unless g.files.any? { |f| f.path == "PrivacyInfo.xcprivacy" }
    ref = g.new_reference("PrivacyInfo.xcprivacy")
    t.resources_build_phase.add_file_reference(ref)
    p.save
    puts "Privacy manifest added to the app"
  else
    puts "Privacy manifest already in the app"
  end
  unless g.children.any? { |c| c.display_name == "InfoPlist.strings" }
    vg = g.new_variant_group("InfoPlist.strings")
    %w[en es].each { |l| r = vg.new_reference("#{l}.lproj/InfoPlist.strings"); r.name = l; r.last_known_file_type = "text.plist.strings" }
    t.resources_build_phase.add_file_reference(vg)
    p.root_object.known_regions = (p.root_object.known_regions + %w[en es Base]).uniq
    p.save
    puts "English and Spanish added to the app"
  end'
npx capacitor-assets generate --ios --iconBackgroundColor '#e19a12' --splashBackgroundColor '#1f5d70' --splashBackgroundColorDark '#13232b' || echo "ICON STEP FAILED (using defaults)"
npx cap sync ios
cd ios/App
if [ -d App.xcworkspace ]; then T=(-workspace App.xcworkspace); else T=(-project App.xcodeproj); fi
echo "${T[@]}" > ../../.xcode-target
grep -n "TARGETED_DEVICE_FAMILY\|IPHONEOS_DEPLOYMENT_TARGET" App.xcodeproj/project.pbxproj | sort -u | head -6 || true
xcodebuild "${T[@]}" -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO ${KA_DERIVED:+-derivedDataPath $KA_DERIVED} -quiet build
echo "IOS SIMULATOR BUILD OK"
