// Shared between the admin guest routes and the public guest submission route.

function extractGuestFields(body) {
  const {
    name,
    thema = '',
    ueber_person = '',
    ueber_thema = '',
    office_number = '',
    email = '',
    start_date = '',
    end_date = '',
    sort_order = 0,
  } = body;
  return { name, thema, ueber_person, ueber_thema, office_number, email, start_date, end_date, sort_order };
}

function validateGuestFields(fields) {
  if (!fields.name || !fields.name.trim()) return 'Name is required.';
  if (!fields.start_date || !fields.end_date) return 'Start date and end date are required.';
  if (fields.end_date < fields.start_date) return 'End date must not be before start date.';
  return null;
}

module.exports = { extractGuestFields, validateGuestFields };
