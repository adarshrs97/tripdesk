/**
 * Links visible <label> text to the form field it describes, app-wide.
 *
 * Many forms are written as   <div><label>Pickup place</label><input …/></div>
 * which looks right but leaves the field without an accessible name. This watcher gives such
 * fields an id and points the label's htmlFor at it, so screen readers announce the label and
 * clicking the label focuses the field. Labels that already wrap a field or have htmlFor are left alone.
 */
const CONTROL = 'input:not([type="hidden"]), select, textarea';
let counter = 0;

function controlFor(label: HTMLLabelElement): HTMLElement | null {
  const next = label.nextElementSibling as HTMLElement | null;
  if (next?.matches(CONTROL)) return next;
  // "<label/><div class='relative'><input/></div>" style wrappers
  const nested = next?.querySelector?.(CONTROL) as HTMLElement | null;
  if (next && nested && next.querySelectorAll(CONTROL).length === 1) return nested;
  const parent = label.parentElement;
  if (parent && parent.querySelectorAll(':scope > label').length === 1) {
    const controls = parent.querySelectorAll(CONTROL);
    if (controls.length === 1) return controls[0] as HTMLElement;
  }
  return null;
}

function linkLabels(root: ParentNode = document) {
  root.querySelectorAll('label:not([for])').forEach((node) => {
    const label = node as HTMLLabelElement;
    if (label.querySelector(CONTROL)) return; // already wraps its field
    const control = controlFor(label);
    if (!control) return;
    if (control.getAttribute('aria-label') || control.getAttribute('aria-labelledby')) return;
    if (!control.id) control.id = `fld-${++counter}`;
    label.htmlFor = control.id;
  });
}

export function startLabelLinker(): void {
  if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
  let scheduled = false;
  const run = () => {
    scheduled = false;
    linkLabels();
  };
  const observer = new MutationObserver(() => {
    if (!scheduled) {
      scheduled = true;
      setTimeout(run, 30);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  linkLabels();
}
