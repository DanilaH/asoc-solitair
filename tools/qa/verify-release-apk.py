import hashlib
import re
import json
from pathlib import Path
import sys
from zipfile import ZipFile

manifest = Path("dist/release-manifest.json").read_bytes()
profile = json.loads(manifest)
if (profile.get("fixtureNavigation") is not False or profile.get("archivedCampaign") is not False or profile.get("archivedEconomy") is not False
        or profile.get("archivedMeta") is not False
        or profile.get("campaignBoardRulesVersion") != 4
        or profile["policies"].get("campaignCore") != "campaign-core-stage1-v1"
        or profile["policies"].get("campaignEconomy") != "e4-m1-r1" or profile["balanceVersion"] != 4):
    raise ValueError("Expected ordinary Rules4 issuance and no fixture navigation")
gameplay = profile.get("gameplayPolicy")
playtest = profile.get("campaignPlaytest")
if playtest:
    campaign_profile = playtest.get("profile")
    suffix = {"azur21-v1": ".azur", "hybrid21-v1": ".hybrid"}.get(campaign_profile)
    if (gameplay is not None or suffix is None or profile["apkVariant"] != "debug"
            or profile["sdkMode"] == "live" or profile.get("packageId") != "com.danilah.asocsolitair.debug" + suffix):
        raise ValueError("Expected an isolated historical campaign playtest")
else:
    if (gameplay is None or gameplay.get("version") != "prerelease267-v1"
            or gameplay.get("start") != 1 or gameplay.get("campaign") not in (200, 1000) or gameplay.get("daily") != 400):
        raise ValueError("Expected the accepted issue 267 gameplay policy")
    hybrid = gameplay.get("hybridBank") or {}
    if (hybrid.get("version") != "hybrid267-r1" or not isinstance(hybrid.get("levels"), int)
            or not 1 <= hybrid["levels"] <= 200 or not re.fullmatch(r"[a-f0-9]{64}", hybrid.get("sha256", ""))):
        raise ValueError("Missing the admitted hybrid campaign bank")
    expansion = gameplay.get("extensionBank")
    if gameplay["campaign"] == 1000:
        if (not expansion or expansion.get("version") != "extension1000-r1"
                or (expansion.get("first"), expansion.get("last"), expansion.get("geometries"), expansion.get("profiles")) != (201, 1000, 2400, 7200)
                or not all(re.fullmatch(r"[a-f0-9]{64}", expansion.get(key, "")) for key in ("manifestSha256", "indexSha256"))):
            raise ValueError("Missing the certified extension bank")
        if profile["androidVersionCode"] >= 100:
            if (expansion.get("editorialRevision") != "extension1000-r2" or expansion.get("revisedProfiles") != 6786 or expansion.get("archivedProfiles") != 7200
                    or not all(re.fullmatch(r"[a-f0-9]{64}", expansion.get(key, "")) for key in ("editorialSha256", "populationSha256"))):
                raise ValueError("Missing the certified editorial revision")
        if profile["androidVersionCode"] >= 101:
            if expansion.get("retiredR2Profiles") != 3 or expansion.get("reselectionSha256") != "824f7117e2edefb300c71c1d059bddd053fb1a0577a45c3678e57b3b7b88bde4":
                raise ValueError("Missing the certified L604 reselection")
    elif expansion is not None:
        raise ValueError("200-level archive must not claim an extension")
if profile["apkVariant"] == "release" and profile["sdkMode"] == "live":
    if gameplay is None or gameplay.get("campaign") != 1000:
        raise ValueError("New store build requires 1000 campaign levels")
    if gameplay.get("candidateIdentity") != "production":
        raise ValueError("Store build must use the production channel of the accepted gameplay policy")
    if (profile["packageId"] != "com.danilah.asocsolitair"
            or profile["capabilities"]["purchases"] != "off"
            or not all(profile["sdkCapabilities"].values())):
        raise ValueError("Store build requires production package, advertising approvals and IAP off")
prefix = "base/assets/public/" if sys.argv[1].endswith(".aab") else "assets/public/"
with ZipFile(sys.argv[1]) as apk:
    if apk.read(prefix + "release-manifest.json") != manifest:
        raise ValueError("APK and web manifests differ")
    files = profile["webPayload"]["files"]
    for path, expected in files.items():
        actual = hashlib.sha256(apk.read(prefix + path)).hexdigest()
        if actual != expected:
            raise ValueError(f"APK web payload differs at {path}")
    payload = "".join(f"{path}\0{digest}\n" for path, digest in files.items())
    if hashlib.sha256(payload.encode()).hexdigest() != profile["webPayload"]["sha256"]:
        raise ValueError("Invalid web payload digest")
print(f"APK contains the verified {len(files)}-file web payload")
