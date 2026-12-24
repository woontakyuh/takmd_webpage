// Weekday westbound Olympic-daero traffic at Dongjak, 2024. Apply the
// normalized hourly profile to the other roads as a proxy, not a live feed.
const weekday = [
  3591, 2559, 2033, 1820, 2378, 4269, 6734, 7511, 7202, 6899, 6752, 6997, 7067, 7115, 6951, 6873, 6660, 6285, 6052,
  6194, 6585, 6748, 6563, 5234,
];

export function riverTime(now: Date) {
  // Seoul's local time is UTC+9 even when the visitor lives elsewhere.
  const seoul = new Date(now.getTime() + 9 * 3600000);
  const date = (seoul.getUTCMonth() + 1) * 100 + seoul.getUTCDate();
  const hour = seoul.getUTCHours(),
    min = seoul.getUTCMinutes();
  // Seoul Future Hangang HQ: https://hangang.seoul.go.kr/www/contents/856.do?mid=849
  const minute = hour * 60 + min;
  const end = date >= 601 && date <= 930 ? 1290 : 1260;
  const fountain =
    date >= 315 &&
    date <= 1031 &&
    minute % 30 < 20 &&
    ((hour === 12 && min < 20) || (minute >= 1170 && minute < end + 20));
  return { density: (weekday[hour] + ((weekday[(hour + 1) % 24] - weekday[hour]) * min) / 60) / 7511, fountain };
}
