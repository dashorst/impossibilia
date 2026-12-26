#!/usr/bin/env bash
# tools/publish.sh [--dry] : puts dist/, which is the version that is live, on the gh-pages branch of github.com/dashorst/impossibilia. Only the built game goes there, with the licence and docs/FRONT.md as its readme: no source and no history of it.
# What lies in dist/drafts is for somebody to look at first and is left out. One commit a time on top of what is there, under GitHub's no-reply address. With --dry it stops before the push and says where it lies.
set -euo pipefail
cd "$(dirname "$0")/.."; REPO=dashorst/impossibilia; [ -f dist/index.html ] || { echo 'build first: dist/ is empty'; exit 1; }
BUILD=$(grep -o 'index-[A-Za-z0-9_-]*\.js' dist/index.html | head -1); WORK=$(mktemp -d); URL=https://github.com/$REPO.git
if git -c credential.helper='!gh auth git-credential' ls-remote --exit-code --heads "$URL" gh-pages > /dev/null 2>&1; then git -c credential.helper='!gh auth git-credential' clone -q --depth 1 --branch gh-pages "$URL" "$WORK/site"; else git init -q -b gh-pages "$WORK/site"; fi
rsync -a --delete --exclude .git --exclude /drafts dist/ "$WORK/site/"; touch "$WORK/site/.nojekyll"; cp LICENSE NOTICE "$WORK/site/"; cp docs/FRONT.md "$WORK/site/README.md"; cd "$WORK/site"
git config user.name dashorst; git config user.email 46626+dashorst@users.noreply.github.com; git add -A
PRIVATE=$(printf '%s\n' '.ts.net' '/home/' "$(hostname -s)." "$(git config --global user.email || true)" | sed '/^$/d')
if grep -rIlF "$PRIVATE" --exclude-dir=.git . ; then echo 'something private is in the build, see above: nothing was sent'; exit 1; fi
if git diff --cached --quiet; then echo "nothing new: $BUILD is there already"; exit 0; fi
git commit -q -m "Impossibilia, $BUILD"; git --no-pager show --stat --format='%an <%ae>%n%s' HEAD | tail -25
if [ "${1:-}" = --dry ]; then echo "not sent, it lies in $WORK/site"; exit 0; fi
git -c credential.helper='!gh auth git-credential' push -q "$URL" gh-pages; echo "sent. https://dashorst.github.io/impossibilia/ shows it within a few minutes"
