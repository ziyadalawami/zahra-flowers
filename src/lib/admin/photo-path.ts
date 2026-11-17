/** The public address of an uploaded product photo (specs/008-admin-panel research R8). Pure. */
export function photoFilePath(fileId: string): string {
  return `/media/products/${fileId}.jpg`;
}
