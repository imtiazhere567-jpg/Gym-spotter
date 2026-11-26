#!/usr/bin/env bash
# Hit every page as the right role; report status, a bad-text check, and expected text.
B=http://localhost:3456
for i in $(seq 1 90); do curl -s -o /dev/null $B/login && break; sleep 1; done
curl -s --max-time 240 $B/api/health; echo
check() { # role-email path expected
  local C; C=$(curl -s "$B/api/dev-login?email=$1")
  local out code; out=$(curl -s --max-time 120 -w '\n%{http_code}' -H "cookie: $C" "$B$2"); code=${out##*$'\n'}
  local bad; bad=$(echo "$out" | grep -oE "PKR|Lahore|Gulberg|\+92|Ali Raza|Hina Shah|Usman|Application error|Unhandled Runtime Error" | sort -u | tr '\n' ' ')
  local ok="-"; [ -n "$3" ] && { echo "$out" | grep -q "$3" && ok="has '$3'" || ok="MISSING '$3'"; }
  printf "%-4s %-48s %s %s\n" "$code" "$2" "$ok" "${bad:+BAD: $bad}"
}
O=owner@spotter.demo
check $O /owner "Kevin Brooks"; check $O "/owner?tab=due" "Blake Adams"; check $O /owner/members "Alex Turner"
check $O /owner/members/1 "Alex Turner"; check $O /owner/packages '\$60'; check $O /owner/fees '\$435'
check $O /owner/sessions "Isaac Price"; check $O /owner/trainers "Ryan Cooper"; check $O /owner/online "Emma Wilson"
check $O /owner/videos "Goblet squat"; check $O /owner/messages "Kevin"; check $O /owner/simulator "Spotter Fitness"
check $O "/owner/simulator?chat=5" "Henry"; check $O /invoice/1 "INV-"
check ryan@spotter.demo /trainer "Alex Turner"; check ryan@spotter.demo /trainer/clients "Ruby Nolan"
check ryan@spotter.demo /trainer/clients/1 "Alex"; check ryan@spotter.demo /trainer/plans "Megan"; check ryan@spotter.demo /trainer/reviews "Zara Allen"
check alex@spotter.demo /member "7:00 PM"; check alex@spotter.demo /member/fees '\$60'; check alex@spotter.demo /member/schedule "Ryan"
check alex@spotter.demo /member/diet "Salmon"
check emma@spotter.demo /client '\$45'; check emma@spotter.demo /client/videos "HIIT"; check emma@spotter.demo /client/plan "Upper body"
check emma@spotter.demo /client/progress " lb"; check emma@spotter.demo "/client/fees?pay=1" "Apple Pay"
check $O /member "Alex"; check $O /client "Emma"; check $O /trainer "Ryan"
