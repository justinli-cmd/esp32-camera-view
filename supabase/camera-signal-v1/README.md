# Second camera LTE signal telemetry (V5.6)

The V5 control web page now contains a 4G signal indicator, but it will show **not available** until the backend and firmware are installed.

## Deploy (manual, in Supabase)
1. Run `supabase/camera-signal-v1/schema.sql` in the project's SQL Editor.
2. Create a new Edge Function `camera-signal-v1`; copy `supabase/camera-signal-v1/index.ts`.
3. Set **Verify JWT = OFF** for this function (headers are verified in the code).
4. Set secrets `CAMERA_SIGNAL_VIEW_TOKEN` and `CAMERA_SIGNAL_DEVICE_TOKEN` to match existing V5 viewer/device credentials. Do **not** place them in GitHub.
5. The firmware must sample `AT+CSQ` and `AT+CEREG?` on an idle modem, then send JSON such as
`{"csq":14,"registered":true}` in a **POST** to `https://<project>.supabase.co/functions/v1/camera-signal-v1` with header `x-device-token`. Rate limit: once every 2–5 minutes, and **never interrupt** existing JPEG HTTPACTION, active motor operations, or pending HTTPTERM. Always use a separate HTTP transaction. Do not send the same JPEG again because of telemetry failures.

## GET response
An authenticated browser GET with `x-view-token` returns `{"ok":true,"signal":{"csq":14,"registered":true,"measured_at":"..."}}`.
CSQ is a coarse RSSI indication (not LTE RSRP/RSRQ/SINR and not speed). The web page marks readings older than 4 minutes as expired. It does not infer a current connection from an old photo.

## Important
No Supabase deployment or firmware flashing has been performed by the GitHub changes. A working signal display requires all three pieces: frontend (done), Edge Function/database (manual), device telemetry (not yet installed).
