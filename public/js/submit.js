(function () {
  const SUCCESS_MESSAGE =
    'Thank you for submitting your details! Once our team has reviewed them, they will appear on the ViewBoard.';

  const form = document.getElementById('submit-form');
  const submitBtn = document.getElementById('submit-btn');
  const formError = document.getElementById('form-error');
  const formSuccess = document.getElementById('form-success');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;
    formSuccess.hidden = true;
    submitBtn.disabled = true;

    try {
      const formData = new FormData(form);
      const res = await fetch('/api/submissions', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');

      formSuccess.textContent = SUCCESS_MESSAGE;
      formSuccess.hidden = false;
      form.reset();
      form.hidden = true;
      document.getElementById('submit-intro').hidden = true; // "please fill in below" no longer applies
    } catch (err) {
      formError.textContent = err.message;
      formError.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });
})();
