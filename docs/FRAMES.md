# Frame protocol

Run `node index.js frames demo '{"frames":6,"fps":3}'` or replace demo with observe. Live capture requires a local permission dialog. Close the sharing indicator to revoke a stream. Stop the CLI with Ctrl+C. Avoid redirecting sensitive frames to disk.

The output is UTF-8 NDJSON. Each line contains one object. Numbers are integers. Coordinates are physical pixels relative to the primary display's top-left corner.

| Field         | Meaning                                                     |
| ------------- | ----------------------------------------------------------- |
| seq           | Zero-based index within this stream                         |
| time          | Capture time in Unix milliseconds                           |
| width, height | Full frame dimensions                                       |
| kind          | full, patch or same                                         |
| base          | For patch and same, the previous seq this update depends on |
| rect          | For patch, an object with x, y, width and height            |
| data          | For full and patch, base64 PNG without a URL prefix         |

Replace the canvas on full. On patch, replace the pixels inside rect using the PNG. On same, keep all pixels. Increment the sequence for all three. If base does not match your current sequence, wait for a full frame. The first frame, resolution changes, large changes, and every 30th sample use full frames. No temporal interpolation or lossy encoding is involved.

Capture is pull-based. The requested rate is a ceiling. The stream ends at the requested count or the consent deadline, whichever comes first. A slow reader reduces the frame count. A cancelled stream or expired grant can terminate with an error. There is no implicit renewal.

The CLI accepts 1–20 fps and 1–1200 frames, with a maximum requested duration of 60 seconds. Defaults are 5 fps and 20 frames. MCP watch is limited to 1–6 samples, 1–10 fps and 16 MiB of base64 data. It returns one text block per record followed by an image block when data exists. Use screenshot for clients that cannot compose patches.
