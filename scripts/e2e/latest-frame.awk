# Frame columns vary across Android versions. Ignore unfinished fences (INT64_MAX)
# and bogus future GPU fence timestamps past the dump's uptime/realtime header.
BEGIN { FS = ","; latest = "0"; ceiling = 0 }
/^Uptime: [0-9]+ Realtime: [0-9]+/ {
  line = $0
  sub(/\r$/, "", line)
  split(line, parts, /[[:space:]]+/)
  uptime_ms = parts[2] + 0
  realtime_ms = parts[4] + 0
  max_ms = realtime_ms > uptime_ms ? realtime_ms : uptime_ms
  ceiling = max_ms * 1000000 + 1000000000
  next
}
/^---PROFILEDATA---/ { completed = 0; next }
$1 == "Flags" {
  completed = 0
  for (i = 1; i <= NF; i++) {
    sub(/\r$/, "", $i)
    if ($i == "FrameCompleted") completed = i
  }
  next
}
completed && $1 ~ /^[0-9]+$/ {
  value = $completed
  sub(/\r$/, "", value)
  if (value !~ /^[0-9]+$/ || value == "9223372036854775807") next
  if (ceiling > 0 && value + 0 > ceiling) next
  if (value + 0 > latest + 0) latest = value
}
END { print latest }
