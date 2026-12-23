import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'package:MeetHourSDKTest/theme/app_theme.dart';

/// The Meet Hour logo (the official one from meethour.io, as a vector): brand blue on light surfaces, white on the
/// blue shell.
class MeetHourLogo extends StatelessWidget {
  const MeetHourLogo({super.key, this.white = false, this.height = 26, this.package});

  final bool white;
  final double height;

  /// The package that bundles assets/meethour_logo.svg, when this app is used as a dependency (Flutter web example).
  final String? package;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
        'assets/meethour_logo.svg',
        package: package,
        height: height,
        width: height * 793.7 / 141.7,
        colorFilter: ColorFilter.mode(white ? Colors.white : AppColors.primary, BlendMode.srcIn),
        semanticsLabel: 'Meet Hour',
      );
}

/// A small rounded square with an icon, in one of the brand's soft colours (the dashboard's coloured icon chips).
class IconChip extends StatelessWidget {
  const IconChip(this.icon, {super.key, this.background = AppColors.light, this.foreground = AppColors.deep, this.size = 36});

  final IconData icon;
  final Color background;
  final Color foreground;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(size * 0.28)),
        child: Icon(icon, size: size * 0.5, color: foreground),
      );
}
