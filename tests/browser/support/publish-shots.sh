#!/usr/bin/env bash
# Publishes screenshots as visual evidence for a PR, and prints Markdown to paste into it.
#
#   tests/browser/support/publish-shots.sh <pr-number> <image>...
#
# Each PR gets its own secret gist ("Screenshots for <owner>/<repo>#<n>"). A gist is a
# separate git repo, so nothing is added to this repo or downloaded by its clones.
# Running again for the same PR adds to that PR's gist. Delete a PR's gist with
# `gh gist delete <id>`; its images then stop showing in the PR.
#
# Secret gists are unlisted, not private: anyone with the link can open them, and the
# PR shows them. Publish only screenshots of seeded data, never 2FA secrets, QR codes,
# recovery codes, or real user data. PNGs are converted to JPEG (macOS `sips`).
set -euo pipefail

pr="${1:?usage: publish-shots.sh <pr-number> <image>...}"
shift
[ "$#" -gt 0 ] || { echo "no images given" >&2; exit 1; }
[[ "$pr" =~ ^[0-9]+$ ]] || { echo "PR number must be numeric: $pr" >&2; exit 1; }

repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
owner=$(gh api user -q .login)
desc="Screenshots for $repo#$pr"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Check names first: two inputs with the same file name would overwrite each other.
names=()
for image in "$@"; do
    [ -f "$image" ] || { echo "not a file: $image" >&2; exit 1; }
    base=$(basename "$image")
    shopt -s nocasematch
    if [[ "$base" == *.png ]] && command -v sips >/dev/null; then base="${base%.*}.jpg"; fi
    shopt -u nocasematch
    for seen in "${names[@]:-}"; do
        [ "$seen" != "$base" ] || { echo "duplicate image name: $base (rename one, e.g. add -before)" >&2; exit 1; }
    done
    names+=("$base")
done

# Find this PR's gist, or create it with a README naming the PR.
id=$(gh api --paginate gists -q ".[] | select(.description == \"$desc\") | .id" | head -n 1)
if [ -z "$id" ]; then
    printf '# %s\n\nVisual evidence for https://github.com/%s/pull/%s\n' "$desc" "$repo" "$pr" \
        > "$work/README.md"
    url=$(gh gist create --desc "$desc" "$work/README.md")
    id="${url##*/}"
    rm "$work/README.md"
fi

# Authenticate gist pushes through gh for these commands only, without changing the
# user's git config.
gitgh() { git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"; }
gitgh clone -q "https://gist.github.com/$id.git" "$work/gist"
i=0
for image in "$@"; do
    base="${names[$i]}"
    i=$((i + 1))
    if [ -e "$work/gist/$base" ]; then
        echo "$base is already in this PR's gist; rename it to keep both" >&2
        exit 1
    fi
    if [[ "$base" == *.jpg && ! "$image" =~ \.[jJ][pP][eE]?[gG]$ ]]; then
        sips -s format jpeg -s formatOptions 80 "$image" --out "$work/gist/$base" >/dev/null
    else
        cp "$image" "$work/gist/$base"
    fi
done

git -C "$work/gist" add -A
git -C "$work/gist" commit -qm "Screenshots for PR #$pr"
gitgh -C "$work/gist" push -q origin HEAD

for name in "${names[@]}"; do
    echo "![${name%.*}](https://gist.githubusercontent.com/$owner/$id/raw/$name)"
done
