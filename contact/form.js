const form = document.querySelector('form');
const otherChoice = document.querySelector('#other-choice');
const other = document.querySelector('#other');
const button = form.querySelector('button');
const confirmation = document.querySelector('dialog');
const details = document.querySelector('#confirmation-details');
confirmation.querySelector('button').addEventListener('click', () => confirmation.close());
const notice = form.querySelector('[role="status"]');

// Turnstile's flexible widget requires at least 300 pixels.
const widget = form.querySelector('.cf-turnstile');
if (widget.clientWidth < 300) widget.dataset.size = 'compact';

function updateOther() {
  other.hidden = other.disabled = !otherChoice.checked;
  other.required = otherChoice.checked;
}

otherChoice.addEventListener('change', updateOther);
window.addEventListener('pageshow', updateOther);
updateOther();

function verificationError() {
  notice.textContent = 'Verification failed. Please check your connection and try again.';
}

button.disabled = false;
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled) return;
  const data = new FormData(form);
  const phone = data.get('phone').trim();
  if (!phone && (data.has('call') || data.has('text'))) {
    form.elements.phone.focus();
    notice.textContent = 'Add a phone number or uncheck the phone permissions.';
    return;
  }
  for (const key of ['subject', 'body', 'other']) {
    if (data.has(key) && !data.get(key).trim()) {
      form.elements[key].focus();
      notice.textContent = 'Please enter more than just spaces.';
      return;
    }
  }
  const token = data.get('cf-turnstile-response');
  if (!token) {
    notice.textContent = window.turnstile
      ? 'Please wait for verification, then try again.'
      : 'Please allow challenges.cloudflare.com and reload to verify your message.';
    return;
  }

  button.disabled = true;
  notice.textContent = 'Sending…';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: data.get('email'),
        phone,
        call: data.has('call'),
        text: data.has('text'),
        inquiry: data.getAll('inquiry'),
        other: data.get('other'),
        subject: data.get('subject'),
        body: data.get('body'),
        token,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 204) {
      form.reset();
      updateOther();
      notice.textContent = '';
      const email = data.get('email');
      details.textContent = response.headers.get('X-Receipt') === 'sent'
        ? `A copy of your message and a submission receipt were sent to ${email}.`
        : `Your message went through, but we couldn’t confirm the copy and receipt to ${email}. You don’t need to resubmit.`;
      button.disabled = false;
      button.focus({ preventScroll: true });
      confirmation.showModal();
    } else if (response.status === 403) {
      verificationError();
    } else if (response.status === 400) {
      notice.textContent = 'Please check your email address and message, then try again.';
    } else {
      notice.textContent = 'Couldn’t send your message. Please try again later.';
    }
  } catch {
    notice.textContent = 'Couldn’t confirm delivery. Please check your connection and try again.';
  } finally {
    button.disabled = false;
    window.turnstile?.reset();
  }
});
