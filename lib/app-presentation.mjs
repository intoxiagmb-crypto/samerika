// App detection. This marker never grants access; authentication is server-side.
// Auth endpoints may select the app's session lifetime after validating credentials.
// The existing Android shell appends this token to its WebView user agent.
const androidAppPattern = String.raw`(?:^|\s)SamerikaAndroid\/\d+(?:\.\d+)*(?=\s|$)`;

export function isAndroidApp(userAgent = '') {
  return new RegExp(androidAppPattern).test(userAgent);
}

// App navigation only; authorization remains enforced by the existing server.
// Shared quotations are retained for the workspace's document/print workflows.
export function isAppWorkspacePath(pathname = '') {
  return pathname === '/enquiry' || pathname === '/portal' || pathname === '/login' || pathname.startsWith('/login/') || pathname.startsWith('/quotation/');
}

// Run in the document head before content paints. No cookie or stored preference:
// opening the same URL in a regular browser must always use the website layout.
export const appPresentationScript = `if(new RegExp(${JSON.stringify(androidAppPattern)}).test(navigator.userAgent)){document.documentElement.setAttribute('data-samerika-app','android');if(!(${isAppWorkspacePath.toString()})(location.pathname)){document.documentElement.setAttribute('data-samerika-app-redirect','true');location.replace('/login');}}`;
