# Browser testing

Use a system browser or an already available Playwright installation when it covers the acceptance criteria. Inspect tool availability and versions before proposing additional dependencies. Playwright is a development tool and should stay out of an application bundle.

- Start the candidate on its documented loopback address and a dedicated port. For deterministic runs, open a fresh context and use mocks or intercept the endpoint with a synthetic fixture.
- Use role and name locators and wait for an observable application result. Use viewport emulation for layouts and browser context configuration for permission flows.
- Record tool versions, Linux browser/headless mode, and whether media was synthetic. Keep test traces free of secrets, learner content, cookies, and external traffic where possible.
- Use real target devices to check operating system permission prompts, codecs, local voice availability, and playback. Treat emulator results as evidence for layout and scripted flow.
- For a personal Cloud preview, use an owner-authenticated configured preview or the Cloud desktop. Keep the candidate private unless the sponsor approves another audience.

Reference tools: [Playwright](https://github.com/microsoft/playwright), [MDN Browser Compatibility Data](https://github.com/mdn/browser-compat-data), [axe-core](https://github.com/dequelabs/axe-core).
