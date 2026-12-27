#!/usr/bin/env bash
# tools/all.sh <outdir> : every check over the build that BASE serves, one log each in <outdir>, one line each here. Exits 1 if any failed. Takes over an hour.
cd "$(dirname "$0")/.." || exit 1; out=${1:?where should the logs go}; mkdir -p "$out"; bad=0
one() { local name=$1; shift; local t=$SECONDS; timeout 2400 "$@" > "$out/$name.log" 2>&1; local c=$?; [ $c = 0 ] || bad=1; printf '%-10s exit %-3s %4ss  %s\n' "$name" $c $((SECONDS - t)) "$(grep -v '^ *{' "$out/$name.log" | tail -1 | cut -c1-200)"; }
one types npx tsc --noEmit
for w in 1 2 3 4 5 6 7 8 9 10 11; do one "play-$w" node tools/play.mjs $w; done
for t in climb steady stair canal planks meadow town paper twins tower ends; do one "$t" node tools/$t.mjs; done
one shaders node tools/shaders.mjs; one brim node tools/brim.mjs; one seen node tools/seen.mjs; one cracks node tools/cracks.mjs; one zoom node tools/zoom.mjs; one afar node tools/afar.mjs; one shade node tools/shade.mjs; one air node tools/air.mjs; one falls node tools/falls.mjs; one tiles node tools/tiles.mjs; one home node tools/home.mjs; one map node tools/map.mjs 4,7,9,10; one aim node tools/aim.mjs; one fuss node tools/fuss.mjs; one word node tools/word.mjs; one plan node tools/plan.mjs; one shown node tools/shown.mjs "$out/shown"; one city node tools/city.mjs; one tips node tools/tips.mjs; one astray node tools/astray.mjs; one bells node tools/bells.mjs; one gate node tools/gate.mjs; one page node tools/page.mjs; one mouth node tools/mouth.mjs
one stuck node tools/stuck.mjs; one held node tools/held.mjs; one landing node tools/landing.mjs; one lamp node tools/lamp.mjs; one bench node tools/bench.mjs; one sluice node tools/sluice.mjs; one still node tools/still.mjs
one robust node tools/robust.mjs; one folio node tools/folio.mjs; one lost-game node tools/lost-game.mjs; one count node tools/count.mjs; one loading node tools/loading.mjs; one keys node tools/keys.mjs; one watch node tools/watch.mjs; one fresh node tools/fresh.mjs; one ties node tools/ties.mjs 1-11 24; one switch node tools/switch.mjs; one adapt node tools/adapt.mjs
one lost node tools/lost.mjs --minutes 10 --seed 1-6 --shots "$out/lost"
for w in 1 4 7; do one "live-$w" node tools/live.mjs $w; done
exit $bad
