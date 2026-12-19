export function JsonPreview({ value }) {
  const formatted =
    typeof value === 'string' ? value : JSON.stringify(value ?? {}, null, 2);

  return (
    <pre className="json-preview">
      <code>{formatted}</code>
    </pre>
  );
}
