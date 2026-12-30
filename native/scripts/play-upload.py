#!/usr/bin/env python3
"""Upload a signed .aab to Google Play as a production release that goes live after Google's review
(Josh, Dec 29, 2026: publish updates automatically). PLAY_STATUS=draft makes a draft instead.
Pass "version:<code>" instead of an .aab path to publish a bundle that is already uploaded.
No key file: GitHub's sign-in token is traded for a short-lived Google token for
gh-play-release@coastline-play-publishing (Workload Identity Federation, biehl11b repos only).
Usage: play-upload.py <package> <aab> <release-notes-file>"""
import os, sys, json, requests
PROVIDER = "projects/242235996362/locations/global/workloadIdentityPools/github/providers/github-actions"
SA = "gh-play-release@coastline-play-publishing.iam.gserviceaccount.com"
pkg, aab, notes_file = sys.argv[1], sys.argv[2], sys.argv[3]

# 1) GitHub OIDC token (needs `permissions: id-token: write`)
r = requests.get(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=https://iam.googleapis.com/" + PROVIDER,
                 headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
r.raise_for_status(); gh = r.json()["value"]
# 2) Trade it for a federated Google token
r = requests.post("https://sts.googleapis.com/v1/token", json={
    "audience": "//iam.googleapis.com/" + PROVIDER, "grantType": "urn:ietf:params:oauth:grant-type:token-exchange",
    "requestedTokenType": "urn:ietf:params:oauth:token-type:access_token", "scope": "https://www.googleapis.com/auth/cloud-platform",
    "subjectTokenType": "urn:ietf:params:oauth:token-type:jwt", "subjectToken": gh})
print("STS", r.status_code); r.raise_for_status(); fed = r.json()["access_token"]
# 3) Act as the release service account for 10 minutes
r = requests.post(f"https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/{SA}:generateAccessToken",
                  headers={"Authorization": "Bearer " + fed},
                  json={"scope": ["https://www.googleapis.com/auth/androidpublisher"], "lifetime": "600s"})
print("SA TOKEN", r.status_code); r.raise_for_status(); tok = r.json()["accessToken"]
H = {"Authorization": "Bearer " + tok}
API = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{pkg}"

r = requests.post(f"{API}/edits", headers=H, json={}); print("EDIT", r.status_code, r.text[:200]); r.raise_for_status()
eid = r.json()["id"]
if aab.startswith("version:"):
    vc = aab.split(":", 1)[1]
else:
  with open(aab, "rb") as f:
    r = requests.post(f"https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/{pkg}/edits/{eid}/bundles?uploadType=media",
                      headers={**H, "Content-Type": "application/octet-stream"}, data=f, timeout=900)
  print("UPLOAD", r.status_code, r.text[:300]); r.raise_for_status()
  vc = str(r.json()["versionCode"])
status = os.environ.get("PLAY_STATUS", "completed")
notes = open(notes_file, encoding="utf-8").read().strip()[:500]
body = {"track": "production", "releases": [{"versionCodes": [vc], "status": status,
        "releaseNotes": [{"language": "en-US", "text": notes}]}]}
r = requests.put(f"{API}/edits/{eid}/tracks/production", headers=H, json=body); print("TRACK", r.status_code, r.text[:300]); r.raise_for_status()
r = requests.post(f"{API}/edits/{eid}:commit", headers=H); print("COMMIT", r.status_code, r.text[:300]); r.raise_for_status()
print(f"RESULT production release {vc} saved as {status}" + (" (goes live after Google's review)" if status == "completed" else ""))
