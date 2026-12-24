'use client';

import Swal from 'sweetalert2';

export async function confirmAction(message, { confirmText = 'Continue', danger = false } = {}) {
  const result = await Swal.fire({
    title: 'Are you sure?',
    text: message,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: 'Cancel',
    confirmButtonColor: danger ? '#dc2626' : '#2f6fed',
    reverseButtons: true,
    focusCancel: true,
    heightAuto: false,
  });
  return result.isConfirmed;
}

export async function promptText(title, { placeholder = '', confirmText = 'Add' } = {}) {
  const result = await Swal.fire({
    title,
    input: 'text',
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: 'Cancel',
    confirmButtonColor: '#2f6fed',
    reverseButtons: true,
    focusCancel: true,
    heightAuto: false,
  });
  return result.isConfirmed ? result.value : null;
}
