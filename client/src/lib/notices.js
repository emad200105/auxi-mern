// Short messages that can come up on any page, such as "+1 point". The Notices part of the
// page shows them.
let show = () => {};

export function notify(text) {
  show(text);
}

// Returns a function that stops listening.
export function onNotice(listener) {
  show = listener;
  return () => {
    if (show === listener) show = () => {};
  };
}
