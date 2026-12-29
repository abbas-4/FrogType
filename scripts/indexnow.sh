#!/usr/bin/env bash
# Tells Bing and the other IndexNow engines about every page in the live sitemap. Run after a deploy that adds or changes pages.
# The key is public by design: it only proves we control the host, so public/<key>.txt must be live first.
set -euo pipefail
cd "$(dirname "$0")/.."
host=www.frogtype.me
key=$(basename "$(ls public/*.txt | grep -E '/[0-9a-f]{32}\.txt$')" .txt)
[ "$(curl -fsS "https://$host/$key.txt")" = "$key" ] || { echo "Key file is not live on $host yet: deploy first." >&2; exit 1; }
curl -fsS "https://$host/sitemap.xml" | node -e '
  const [host, key] = process.argv.slice(1);
  const urlList = [...require("fs").readFileSync(0, "utf8").matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
  if (!urlList.length) throw new Error("No URLs in the sitemap");
  console.error(`Submitting ${urlList.length} URLs`);
  console.log(JSON.stringify({ host, key, urlList }));
' "$host" "$key" |
  curl -sS --fail-with-body -w 'IndexNow answered %{http_code} (200 accepted, 202 accepted with the key check pending)\n' \
    -H 'Content-Type: application/json; charset=utf-8' --data-binary @- https://api.indexnow.org/indexnow
