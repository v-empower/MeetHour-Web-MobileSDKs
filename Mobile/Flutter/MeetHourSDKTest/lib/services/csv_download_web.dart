import 'dart:js_interop';

import 'package:web/web.dart' as web;

/// Offers [csv] as a download named [filename] (a text/csv Blob and a temporary link).
Future<bool> downloadCsv(String filename, String csv) async {
  final blob = web.Blob([csv.toJS].toJS, web.BlobPropertyBag(type: 'text/csv'));
  final url = web.URL.createObjectURL(blob);
  final link = web.document.createElement('a') as web.HTMLAnchorElement
    ..href = url
    ..download = filename;
  web.document.body!.append(link);
  link.click();
  link.remove();
  web.URL.revokeObjectURL(url);
  return true;
}
