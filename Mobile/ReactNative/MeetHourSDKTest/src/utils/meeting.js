const pad = value => String(value).padStart(2, '0');

/** The date and time fields the Meet Hour schedule meeting API expects. */
export function toMeetingDateTime(date) {
  const hours = date.getHours() % 12 || 12;

  return {
    meeting_date: `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`,
    meeting_time: `${pad(hours)}:${pad(date.getMinutes())}`,
    meeting_meridiem: date.getHours() >= 12 ? 'PM' : 'AM',
  };
}

export function formatDate(date) {
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime(date) {
  const {meeting_time, meeting_meridiem} = toMeetingDateTime(date);

  return `${meeting_time} ${meeting_meridiem}`;
}

/** Accepts a meeting ID or a meeting link such as https://meethour.io/MHR123456. */
export function meetingIdFrom(text) {
  const value = text.trim();
  const match = value.match(/^https?:\/\/[^/]+\/([^/?#]+)/i);

  return match ? match[1] : value;
}

export function personName(person, fallback = '') {
  const name = `${person?.first_name || ''} ${person?.last_name || ''}`.trim();

  return name || person?.name || person?.email || fallback;
}
