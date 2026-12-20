# Seeds

WOS seeds **no incident data**. The only reference data (the nine cause categories) is created by migration `0001_foundation.sql`.

The fictional demonstration incident is not a seed. It is created by `npm run demo:load` (refused in production) by driving it through the real workflow, and removed with `npm run demo:remove`. Its definition lives in `backend/src/demonstration.ts`.
