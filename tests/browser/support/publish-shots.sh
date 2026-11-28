#!/usr/bin/env bash
# Publishes screenshots as visual evidence for a PR, and prints Markdown to paste into it.
#
#   tests/browser/support/publish-shots.sh <pr-number> <image>...
#
# Images go to the `pr-screenshots` branch under pr-<number>/. That branch shares no
# history with the code, and CI doesn't run on it. PNGs are converted to JPEG (with
# macOS `sips`) to keep the branch small. THE REPO IS PUBLIC: publish only screenshots
# of seeded data, never 2FA secrets, QR codes, recovery codes, or real user data.
set -euo pipefail

pr="${1:?usage: publish-shots.sh <pr-number> <image>...}"
shift
[ "$#" -gt 0 ] || { echo "no images given" >&2; exit 1; }
[[ "$pr" =~ ^[0-9]+$ ]] || { echo "PR number must be numeric: $pr" >&2; exit 1; }

branch=pr-screenshots
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
root=$(git rev-parse --show-toplevel)
work=$(mktemp -d)
trap 'git -C "$root" worktree remove --force "$work" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

if git -C "$root" ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
    git -C "$root" fetch -q origin "$branch"
    git -C "$root" worktree add -q --detach "$work" "origin/$branch"
else
    git -C "$root" worktree add -q --detach "$work"
    git -C "$work" checkout -q --orphan "$branch"
    git -C "$work" rm -rqf .
    printf '# PR screenshots\n\nVisual evidence for pull requests, one folder per PR. Not part of the app.\n' > "$work/README.md"
    git -C "$work" add README.md
fi

mkdir -p "$work/pr-$pr"
names=()
for image in "$@"; do
    base=$(basename "$image")
    if [[ "$base" == *.png ]] && command -v sips >/dev/null; then
        base="${base%.png}.jpg"
        sips -s format jpeg -s formatOptions 80 "$image" --out "$work/pr-$pr/$base" >/dev/null
    else
        cp "$image" "$work/pr-$pr/$base"
    fi
    names+=("$base")
done

git -C "$work" add "pr-$pr"
if git -C "$work" diff --cached --quiet; then
    echo "nothing new to publish" >&2
else
    git -C "$work" commit -qm "Screenshots for PR #$pr"
    git -C "$work" push -q origin "HEAD:refs/heads/$branch"
fi

for name in "${names[@]}"; do
    label="${name%.*}"
    echo "![$label](https://raw.githubusercontent.com/$repo/$branch/pr-$pr/$name)"
done
