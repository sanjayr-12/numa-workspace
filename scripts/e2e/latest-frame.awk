# Frame columns vary across Android versions. Ignore unfinished fences (INT64_MAX).
BEGIN { FS = ","; latest = "0" }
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
  if (value ~ /^[0-9]+$/ && value != "9223372036854775807" && value + 0 > latest + 0) latest = value
}
END { print latest }
