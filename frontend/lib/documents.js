export function appendDocuments(formData, documents) {
  documents.forEach((document, index) => {
    formData.append(`documents[${index}]`, document.file);
    formData.append(`document_names[${index}]`, document.name.trim());
  });
}
