#!/usr/bin/env bash
set -euo pipefail

[[ "$GITHUB_REPOSITORY" == yudong820/XVault && "$GITHUB_REF" == refs/heads/main ]]
[[ "$VERSION" =~ ^[0-9]+(\.[0-9]+)+$ ]]
tag="v$VERSION"
check_main() {
  local remote
  remote=$(git ls-remote --exit-code origin refs/heads/main | cut -f1)
  [[ "$remote" == "$1" ]] || { echo "main changed during this run, refusing stale publication"; exit 1; }
}

check_main "$GITHUB_SHA"
git add -- XVault.user.js XVault.meta.js XVault-Update/upstream.txt
if ! git diff --cached --quiet; then
  git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit -m "Sync BetterX and release XVault $VERSION"
  git push origin HEAD:refs/heads/main
fi
sha=$(git rev-parse HEAD)
check_main "$sha"

# A failed asset upload may leave a draft. Never replace published assets.
if draft=$(gh release view "$tag" --json isDraft --jq .isDraft); then
  if [[ "$draft" == true ]]; then
    [[ "$(gh release view "$tag" --json targetCommitish --jq .targetCommitish)" == "$sha" ]]
    gh release upload "$tag" XVault.user.js XVault.meta.js --clobber
    gh release edit "$tag" --draft=false --latest
  fi
else
  gh release create "$tag" XVault.user.js XVault.meta.js --target "$sha" --latest \
    --title "XVault $VERSION" --notes "Based on BetterX ${VERSION%.*}. Passed merge, rollback and Chromium regression tests."
fi

# A rerun after an interrupted release can complete the stable branch update.
git fetch --no-tags origin "refs/tags/$tag:refs/tags/$tag"
git diff --exit-code --quiet "$tag" HEAD -- XVault.user.js XVault.meta.js XVault-Update/upstream.txt
out=$(mktemp -d)
gh release download "$tag" --dir "$out" --pattern 'XVault.*.js'
for file in XVault.user.js XVault.meta.js; do cmp "$file" "$out/$file"; done
check_main "$sha"

# Keep old URLs valid. Isolate the package index from the checkout, and
# publish the rollback files before exposing the new menu on stable.
node XVault-Update/rollback.cjs "$out/rollback"
(
  export GIT_INDEX_FILE="$out/rollback-index"
  parents=()
  if git show-ref --verify --quiet refs/remotes/origin/rollback; then
    git read-tree refs/remotes/origin/rollback
    parents=(-p refs/remotes/origin/rollback)
  else
    git read-tree --empty
  fi
  for file in "$out"/rollback/v*.user.js; do
    blob=$(git hash-object -w -- "$file")
    dest="$tag/$(basename "$file")"
    if existing=$(git rev-parse --verify --quiet ":$dest"); then
      [[ "$existing" == "$blob" ]] || { echo "Rollback package changed"; exit 1; }
    fi
    git update-index --add --cacheinfo "100644,$blob,$dest"
  done
  tree=$(git write-tree)
  commit=$(git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit-tree "$tree" "${parents[@]}" -m "Rollback packages for $tag")
  git push origin "$commit:refs/heads/rollback"
)
check_main "$sha"
git push origin HEAD:refs/heads/stable
echo "Published [XVault $VERSION](https://github.com/$GITHUB_REPOSITORY/releases/tag/$tag)" >> "$GITHUB_STEP_SUMMARY"
