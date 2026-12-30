import 'package:flutter/material.dart';

/// Meet Hour brand colours (the dashboard's theme): slate blue #4B6790, Roboto, calm cards.
class AppColors {
  static const primary = Color(0xFF4B6790);
  static const primaryDark = Color(0xFF3D5577);
  static const primarySoft = Color(0xFFE6EDF7);
  static const accent = Color(0xFF395EC1);
  static const deep = Color(0xFF15329A);
  static const light = Color(0xFFE6F3FF);
  static const background = Color(0xFFF1F5F9);
  static const card = Color(0xFFFFFFFF);
  static const border = Color(0xFFD8DEE8);
  static const divider = Color(0xFFEEF1F5);
  static const text = Color(0xFF1E293B);
  static const muted = Color(0xFF5B6678);
  static const placeholder = Color(0xFF8391A5);
  static const success = Color(0xFF3F5C04);
  static const successSoft = Color(0xFFEEF7D9);
  static const warning = Color(0xFF8A4600);
  static const warningSoft = Color(0xFFFFEFD9);
  static const danger = Color(0xFFA61B1B);
  static const dangerSoft = Color(0xFFFFE3E3);
  static const violet = Color(0xFF5B3DB0);
  static const violetSoft = Color(0xFFEFEAFB);
  // Wide (tablet / web) layout: a blue shell around a rounded content panel, as on the Meet Hour dashboard.
  static const sidebar = primary;
  static const sidebarText = Color(0xFFFFFFFF);
  static const sidebarActive = Color(0xFFFFFFFF);
  static const codeBackground = Color(0xFF1F2A3D);
  static const codeText = Color(0xFFE2E8F0);
}

ThemeData get appTheme => ThemeData(
      useMaterial3: true,
      fontFamily: 'Roboto',
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.primary,
        primary: AppColors.primary,
        surface: AppColors.card,
      ),
      scaffoldBackgroundColor: AppColors.background,
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.card,
        foregroundColor: AppColors.text,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.card,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
        hintStyle: const TextStyle(color: AppColors.placeholder),
        labelStyle: const TextStyle(color: AppColors.muted),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColors.primary, width: 1.5),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          minimumSize: const Size.fromHeight(48),
          backgroundColor: AppColors.primary,
          foregroundColor: Colors.white,
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AppColors.primary,
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      dividerColor: AppColors.border,
    );

/// Page header: a white card with the page's icon chip, title and one-line subtitle (as on the Meet Hour dashboard).
class AppPageHeading extends StatelessWidget {
  const AppPageHeading({super.key, required this.title, required this.subtitle, this.icon, this.actions = const []});

  final String title;
  final String subtitle;
  final IconData? icon;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(16),
          boxShadow: const [BoxShadow(color: Color(0x0F141E32), blurRadius: 2, offset: Offset(0, 1))],
        ),
        child: Row(
          children: [
            if (icon != null) ...[
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(color: AppColors.primary, borderRadius: BorderRadius.circular(12)),
                child: Icon(icon, color: Colors.white),
              ),
              const SizedBox(width: 14),
            ],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.text)),
                  const SizedBox(height: 2),
                  Text(subtitle, style: const TextStyle(fontSize: 14, height: 1.4, color: AppColors.muted)),
                ],
              ),
            ),
            ...actions,
          ],
        ),
      );
}

class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.padding = 16});

  final Widget child;
  final double padding;

  // A Material (not a decorated Container) so list tiles inside a card show their ink and selection.
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Material(
          color: AppColors.card,
          clipBehavior: Clip.antiAlias,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
            side: const BorderSide(color: AppColors.border),
          ),
          child: Padding(
            padding: EdgeInsets.all(padding),
            child: SizedBox(width: double.infinity, child: child),
          ),
        ),
      );
}

class AppCardTitle extends StatelessWidget {
  const AppCardTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontSize: 18,
          fontWeight: FontWeight.w700,
          color: AppColors.text,
        ),
      );
}
