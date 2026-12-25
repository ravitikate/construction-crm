'use client';

import Swal from 'sweetalert2';

const baseClasses = {
  container: 'v1-swal-container',
  popup: 'v1-swal-popup',
  title: 'v1-swal-title',
  htmlContainer: 'v1-swal-text',
  actions: 'v1-swal-actions',
  confirmButton: 'btn primary v1-swal-btn',
  cancelButton: 'btn v1-swal-btn',
  input: 'input v1-swal-input',
  validationMessage: 'v1-swal-validation',
};

export async function confirmAction(message, { title = 'Are you sure?', confirmText = 'Continue', cancelText = 'Cancel', danger = false } = {}) {
  const result = await Swal.fire({
    title,
    text: message,
    icon: danger ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    buttonsStyling: false,
    reverseButtons: true,
    focusCancel: true,
    heightAuto: false,
    customClass: {
      ...baseClasses,
      popup: `v1-swal-popup${danger ? ' is-danger' : ''}`,
      confirmButton: `btn ${danger ? 'danger-solid' : 'primary'} v1-swal-btn`,
    },
  });
  return result.isConfirmed;
}

export async function promptText(title, { placeholder = '', confirmText = 'Add', cancelText = 'Cancel' } = {}) {
  const result = await Swal.fire({
    title,
    input: 'text',
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    buttonsStyling: false,
    reverseButtons: true,
    focusCancel: true,
    heightAuto: false,
    customClass: baseClasses,
  });
  return result.isConfirmed ? result.value : null;
}
