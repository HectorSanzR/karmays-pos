/** Una foto de celular pesa varios megas; a la base va una copia liviana. */
const LADO_MAXIMO = 1400;
const CALIDAD = 0.7;

export async function achicar(archivo: File | Blob): Promise<Blob> {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(mapa.width, mapa.height));

  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(mapa.width * escala);
  lienzo.height = Math.round(mapa.height * escala);
  lienzo.getContext('2d')!.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);

  return new Promise((resolver, rechazar) =>
    lienzo.toBlob(
      (b) => (b ? resolver(b) : rechazar(new Error('No se pudo procesar la imagen'))),
      'image/jpeg',
      CALIDAD,
    ),
  );
}
