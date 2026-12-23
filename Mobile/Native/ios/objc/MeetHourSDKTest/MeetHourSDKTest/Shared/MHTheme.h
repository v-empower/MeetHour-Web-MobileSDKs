//
//  MHTheme.h
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  The Meet Hour dashboard's palette and the building blocks every page uses (cards, labels, buttons, alerts,
//  badges, fields). Colours are the same as Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart.

#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

typedef void (^MHAction)(void);

typedef NS_ENUM(NSInteger, MHButtonStyle) {
    MHButtonStylePrimary,
    MHButtonStyleSecondary,
    MHButtonStyleDanger,
    MHButtonStyleLink,
};

typedef NS_ENUM(NSInteger, MHTone) {
    MHToneInfo,
    MHToneSuccess,
    MHToneWarning,
    MHToneDanger,
    MHToneViolet,
    MHToneMuted,
};

@interface MHTheme : NSObject
@property (class, nonatomic, readonly) UIColor *primary;
@property (class, nonatomic, readonly) UIColor *primaryDark;
@property (class, nonatomic, readonly) UIColor *primarySoft;
@property (class, nonatomic, readonly) UIColor *background;
@property (class, nonatomic, readonly) UIColor *border;
@property (class, nonatomic, readonly) UIColor *divider;
@property (class, nonatomic, readonly) UIColor *text;
@property (class, nonatomic, readonly) UIColor *muted;
@property (class, nonatomic, readonly) UIColor *placeholder;
@property (class, nonatomic, readonly) UIColor *codeBackground;

/// Background and text colour of a badge or alert tone.
+ (UIColor *)softColorForTone:(MHTone)tone;
+ (UIColor *)strongColorForTone:(MHTone)tone;
@end

/// A label that wraps.
UILabel *MHLabel(NSString *text, CGFloat size, UIFontWeight weight, UIColor *color);
/// Card title (bold 17).
UILabel *MHTitle(NSString *text);
/// Muted small text.
UILabel *MHHint(NSString *text);
/// Vertical stack with spacing.
UIStackView *MHVStack(NSArray<UIView *> *views, CGFloat spacing);
/// Horizontal stack, centred, with spacing.
UIStackView *MHHStack(NSArray<UIView *> *views, CGFloat spacing);
/// White card with radius 16 and a border, holding the views vertically.
UIStackView *MHCard(NSArray<UIView *> *views);
/// A button that runs the block on tap.
UIButton *MHButton(NSString *title, MHButtonStyle style, MHAction action);
/// A small button (for rows).
UIButton *MHSmallButton(NSString *title, MHButtonStyle style, MHAction action);
/// Coloured alert box with the text.
UIView *MHAlertView(MHTone tone, NSString *text);
/// Rounded badge.
UIView *MHBadge(NSString *text, MHTone tone);
/// Bordered text field.
UITextField *MHField(NSString *placeholder, NSString *_Nullable value);
/// Bordered multi-line text view.
UITextView *MHTextArea(NSString *_Nullable value, CGFloat height);
/// A field with a small label above it.
UIView *MHLabeled(NSString *label, UIView *control);
/// A row with a label and a switch that calls the block when changed.
UIView *MHSwitchRow(NSString *text, BOOL on, void (^_Nullable changed)(BOOL on), UISwitch *_Nullable *_Nullable outSwitch);
/// "Key: value" row.
UIView *MHKeyValue(NSString *key, NSString *value);
/// Stat tile: a label and a big number.
UIView *MHStatTile(NSString *label, NSString *value);
/// Monospaced code block on the dark code background.
UIView *MHCodeBlock(NSString *text);
/// Empty state text.
UIView *MHEmpty(NSString *text);
/// Hairline divider.
UIView *MHDivider(void);
/// Segmented control in the brand colour.
UISegmentedControl *MHSegmented(NSArray<NSString *> *items, NSInteger selected, void (^changed)(NSInteger index));
/// Tabs as a scrollable row of pills, for more tabs than fit a segmented control on a phone.
UIView *MHPillTabs(NSArray<NSString *> *items, NSInteger selected, void (^changed)(NSInteger index));
/// A pop-up button that shows a menu of choices and calls the block with the chosen index.
UIButton *MHMenuButton(NSArray<NSString *> *titles, NSInteger selected, void (^changed)(NSInteger index));
/// 48 pt primary chip with a white SF Symbol.
UIView *MHIconChip(NSString *symbol);

NS_ASSUME_NONNULL_END
