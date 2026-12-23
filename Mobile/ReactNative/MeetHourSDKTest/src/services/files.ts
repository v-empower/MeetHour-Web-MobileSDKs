/**
 * Picking files for uploads, with @react-native-documents/picker (the maintained successor of
 * react-native-document-picker): one native picker on iOS (UIDocumentPicker) and Android (Storage Access Framework),
 * New Architecture (TurboModule) support, React Native >= 0.79, no extra permissions.
 *
 * The SDK uploads `{uri, name, type}` as a multipart file field, so the picked file is passed on as it is.
 */
import {errorCodes, isErrorWithCode, pick, types} from '@react-native-documents/picker';

export type PickedFile = {uri: string; name: string; type?: string};

// `types` holds MIME types on Android and UTIs on iOS. Some Android file providers label CSV files as Excel.
const KINDS = {
  image: [types.images],
  media: [types.images, types.video],
  csv: [...([] as string[]).concat(types.csv), types.plainText, types.xls],
};

/** Lets the user pick one file. Resolves null when they cancel. */
export async function pickFile(kind: keyof typeof KINDS): Promise<PickedFile | null> {
  try {
    const [file] = await pick({type: KINDS[kind], allowMultiSelection: false});
    if (!file?.uri) {
      return null;
    }
    return {uri: file.uri, name: file.name ?? 'upload', type: file.type ?? mimeOf(file.name ?? '')};
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
      return null;
    }
    throw error;
  }
}

/** Reads a picked text file (CSV). React Native's fetch reads file:// (iOS) and content:// (Android) URIs. */
export async function readText(file: PickedFile): Promise<string> {
  const response = await fetch(file.uri);
  return response.text();
}

/** The MIME type of an image or video by its extension. */
export function mimeOf(filename: string): string | undefined {
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    csv: 'text/csv',
  };
  const dot = filename.lastIndexOf('.');
  return dot < 0 ? undefined : map[filename.slice(dot + 1).toLowerCase()];
}
