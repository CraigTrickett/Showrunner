# Starting an event from a previous one

On the **Events** page, **Duplicate** on any event opens "New event from …". Choose the new name, dates and
location (the dates start a year on, on the same weekday), and whether to bring the staff names across.
The original event is only ever read. Nothing is written to it.

## What happens to each kind of information

| Information | In the new event |
|---|---|
| Setup: hours, shift length, staff per shift, time zone, description | Copied |
| Staff roster | Names only, if ticked. No shifts, hours or contact details. |
| Key stakeholders | Copied, with the same ids so references still work |
| Notes | Copied |
| Which areas are required | Copied |
| Budget: categories, currency, line descriptions, vendors, owners, **forecasts** | Copied |
| Budget: last approved figures | Become the new event's **draft**, to be confirmed. Old approvals are not carried. |
| Budget: **committed and actual** figures, invoices, due dates, PO numbers | **Not copied**. Lines are reopened. |
| Tasks | Copied, **reopened**. Completion is forgotten. |
| Deadlines | Moved by the distance between the two start dates, and marked **Indicative** until someone confirms or edits them |
| Schedule rooms, layouts and settings | Copied |
| Schedule agenda, break blocks and room set-ups | Moved with the dates. A session whose day does not exist in the new event goes back to waiting to be placed. |
| Keynote sessions | Structure copied. Back to the first stage, sign-off cleared, rehearsals moved and not done. |
| **Links to documents**: the Resources area, links in notes and area essentials, keynote slide decks and slide links, schedule presentation links, meeting links | **Not copied** |
| Booked shifts | **Not copied** |

## Guarantees, each covered by a test

- Nothing is written to the original event, in this device's storage or in the shared database.
- The Resources area is never read, so no link can come across by accident.
- Everything is read before anything is created, so a failure cannot leave half an event.
- If something cannot be read or shared, the event is still created and the person is told.
