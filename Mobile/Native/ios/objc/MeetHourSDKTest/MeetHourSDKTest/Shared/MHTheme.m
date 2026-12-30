//
//  MHTheme.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHTheme.h"

static UIColor *MHRGB(NSUInteger hex) {
    return [UIColor colorWithRed:((hex >> 16) & 0xFF) / 255.0 green:((hex >> 8) & 0xFF) / 255.0 blue:(hex & 0xFF) / 255.0 alpha:1];
}

@implementation MHTheme
+ (UIColor *)primary { return MHRGB(0x4B6790); }
+ (UIColor *)primaryDark { return MHRGB(0x3D5577); }
+ (UIColor *)primarySoft { return MHRGB(0xE6EDF7); }
+ (UIColor *)background { return MHRGB(0xF1F5F9); }
+ (UIColor *)border { return MHRGB(0xD8DEE8); }
+ (UIColor *)divider { return MHRGB(0xE8EDF4); }
+ (UIColor *)text { return MHRGB(0x1E293B); }
+ (UIColor *)muted { return MHRGB(0x5B6678); }
+ (UIColor *)placeholder { return MHRGB(0x8391A5); }
+ (UIColor *)codeBackground { return MHRGB(0x1F2A3D); }

+ (UIColor *)softColorForTone:(MHTone)tone {
    switch (tone) {
        case MHToneInfo: return MHRGB(0xE6EDF7);
        case MHToneSuccess: return MHRGB(0xEEF7D9);
        case MHToneWarning: return MHRGB(0xFFEFD9);
        case MHToneDanger: return MHRGB(0xFFE3E3);
        case MHToneViolet: return MHRGB(0xEFEAFB);
        case MHToneMuted: return MHRGB(0xE8EDF4);
    }
}

+ (UIColor *)strongColorForTone:(MHTone)tone {
    switch (tone) {
        case MHToneInfo: return MHRGB(0x3D5577);
        case MHToneSuccess: return MHRGB(0x3F5C04);
        case MHToneWarning: return MHRGB(0x8A4600);
        case MHToneDanger: return MHRGB(0xA61B1B);
        case MHToneViolet: return MHRGB(0x5B3DB0);
        case MHToneMuted: return MHRGB(0x5B6678);
    }
}
@end

UILabel *MHLabel(NSString *text, CGFloat size, UIFontWeight weight, UIColor *color) {
    UILabel *label = [[UILabel alloc] init];
    label.text = text;
    label.numberOfLines = 0;
    label.font = [UIFont systemFontOfSize:size weight:weight];
    label.textColor = color;
    return label;
}

UILabel *MHTitle(NSString *text) {
    UILabel *label = MHLabel(text, 17, UIFontWeightBold, MHTheme.text);
    label.accessibilityTraits = UIAccessibilityTraitHeader;
    return label;
}

UILabel *MHHint(NSString *text) {
    return MHLabel(text, 13, UIFontWeightRegular, MHTheme.muted);
}

UIStackView *MHVStack(NSArray<UIView *> *views, CGFloat spacing) {
    UIStackView *stack = [[UIStackView alloc] initWithArrangedSubviews:views];
    stack.axis = UILayoutConstraintAxisVertical;
    stack.spacing = spacing;
    return stack;
}

UIStackView *MHHStack(NSArray<UIView *> *views, CGFloat spacing) {
    UIStackView *stack = [[UIStackView alloc] initWithArrangedSubviews:views];
    stack.axis = UILayoutConstraintAxisHorizontal;
    stack.alignment = UIStackViewAlignmentCenter;
    stack.spacing = spacing;
    return stack;
}

UIStackView *MHCard(NSArray<UIView *> *views) {
    UIStackView *card = MHVStack(views, 10);
    card.layoutMarginsRelativeArrangement = YES;
    card.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(16, 16, 16, 16);
    card.backgroundColor = UIColor.whiteColor;
    card.layer.cornerRadius = 16;
    card.layer.borderWidth = 1;
    card.layer.borderColor = MHTheme.border.CGColor;
    return card;
}

static UIButton *MHMakeButton(NSString *title, MHButtonStyle style, MHAction action, BOOL small) {
    UIButtonConfiguration *config;
    switch (style) {
        case MHButtonStylePrimary:
            config = [UIButtonConfiguration filledButtonConfiguration];
            config.baseBackgroundColor = MHTheme.primary;
            config.baseForegroundColor = UIColor.whiteColor;
            break;
        case MHButtonStyleSecondary:
            config = [UIButtonConfiguration plainButtonConfiguration];
            config.baseForegroundColor = MHTheme.primary;
            config.background.strokeColor = MHTheme.border;
            config.background.strokeWidth = 1;
            config.background.backgroundColor = UIColor.whiteColor;
            break;
        case MHButtonStyleDanger:
            config = [UIButtonConfiguration plainButtonConfiguration];
            config.baseForegroundColor = [MHTheme strongColorForTone:MHToneDanger];
            break;
        case MHButtonStyleLink:
            config = [UIButtonConfiguration plainButtonConfiguration];
            config.baseForegroundColor = MHTheme.primary;
            break;
    }
    config.background.cornerRadius = 10;
    config.cornerStyle = UIButtonConfigurationCornerStyleFixed;
    config.title = title;
    UIFont *font = [UIFont systemFontOfSize:small ? 14 : 16 weight:UIFontWeightSemibold];
    config.titleTextAttributesTransformer = ^NSDictionary<NSAttributedStringKey, id> *(NSDictionary<NSAttributedStringKey, id> *attributes) {
        NSMutableDictionary *copy = [attributes mutableCopy];
        copy[NSFontAttributeName] = font;
        return copy;
    };
    if (small) {
        config.contentInsets = NSDirectionalEdgeInsetsMake(6, 10, 6, 10);
    }
    UIButton *button = [UIButton buttonWithConfiguration:config primaryAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
        if (action) action();
    }]];
    if (!small && style != MHButtonStyleLink) {
        [button.heightAnchor constraintGreaterThanOrEqualToConstant:46].active = YES;
    }
    return button;
}

UIButton *MHButton(NSString *title, MHButtonStyle style, MHAction action) {
    return MHMakeButton(title, style, action, NO);
}

UIButton *MHSmallButton(NSString *title, MHButtonStyle style, MHAction action) {
    return MHMakeButton(title, style, action, YES);
}

UIView *MHAlertView(MHTone tone, NSString *text) {
    UILabel *label = MHLabel(text, 14, UIFontWeightRegular, [MHTheme strongColorForTone:tone]);
    UIStackView *box = MHVStack(@[label], 0);
    box.layoutMarginsRelativeArrangement = YES;
    box.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(12, 14, 12, 14);
    box.backgroundColor = [MHTheme softColorForTone:tone];
    box.layer.cornerRadius = 12;
    return box;
}

UIView *MHBadge(NSString *text, MHTone tone) {
    UILabel *label = MHLabel(text, 12, UIFontWeightSemibold, [MHTheme strongColorForTone:tone]);
    label.numberOfLines = 1;
    UIStackView *box = MHHStack(@[label], 0);
    box.layoutMarginsRelativeArrangement = YES;
    box.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(3, 8, 3, 8);
    box.backgroundColor = [MHTheme softColorForTone:tone];
    box.layer.cornerRadius = 10;
    [box setContentHuggingPriority:UILayoutPriorityRequired forAxis:UILayoutConstraintAxisHorizontal];
    [box setContentCompressionResistancePriority:UILayoutPriorityRequired forAxis:UILayoutConstraintAxisHorizontal];
    return box;
}

UITextField *MHField(NSString *placeholder, NSString *value) {
    UITextField *field = [[UITextField alloc] init];
    field.placeholder = placeholder;
    field.accessibilityLabel = placeholder;
    field.text = value;
    field.autocapitalizationType = UITextAutocapitalizationTypeNone;
    field.autocorrectionType = UITextAutocorrectionTypeNo;
    field.backgroundColor = UIColor.whiteColor;
    field.textColor = MHTheme.text;
    field.layer.cornerRadius = 10;
    field.layer.borderWidth = 1;
    field.layer.borderColor = MHTheme.border.CGColor;
    field.leftView = [[UIView alloc] initWithFrame:CGRectMake(0, 0, 12, 1)];
    field.leftViewMode = UITextFieldViewModeAlways;
    field.clearButtonMode = UITextFieldViewModeWhileEditing;
    [field.heightAnchor constraintEqualToConstant:46].active = YES;
    return field;
}

UITextView *MHTextArea(NSString *value, CGFloat height) {
    UITextView *view = [[UITextView alloc] init];
    view.text = value;
    view.font = [UIFont systemFontOfSize:15];
    view.textColor = MHTheme.text;
    view.autocapitalizationType = UITextAutocapitalizationTypeNone;
    view.autocorrectionType = UITextAutocorrectionTypeNo;
    view.layer.cornerRadius = 10;
    view.layer.borderWidth = 1;
    view.layer.borderColor = MHTheme.border.CGColor;
    view.textContainerInset = UIEdgeInsetsMake(10, 8, 10, 8);
    [view.heightAnchor constraintEqualToConstant:height].active = YES;
    return view;
}

UIView *MHLabeled(NSString *label, UIView *control) {
    UILabel *caption = MHLabel(label, 13, UIFontWeightSemibold, MHTheme.muted);
    if (!control.accessibilityLabel) control.accessibilityLabel = label;
    return MHVStack(@[caption, control], 6);
}

UIView *MHSwitchRow(NSString *text, BOOL on, void (^changed)(BOOL on), UISwitch **outSwitch) {
    UISwitch *toggle = [[UISwitch alloc] init];
    toggle.on = on;
    toggle.onTintColor = MHTheme.primary;
    toggle.accessibilityLabel = text;
    if (changed) {
        [toggle addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
            changed(((UISwitch *)a.sender).isOn);
        }] forControlEvents:UIControlEventValueChanged];
    }
    if (outSwitch) *outSwitch = toggle;
    return MHHStack(@[MHLabel(text, 15, UIFontWeightRegular, MHTheme.text), toggle], 8);
}

UIView *MHKeyValue(NSString *key, NSString *value) {
    UILabel *k = MHLabel(key, 14, UIFontWeightRegular, MHTheme.muted);
    [k.widthAnchor constraintEqualToConstant:120].active = YES;
    UILabel *v = MHLabel(value.length ? value : @"—", 14, UIFontWeightMedium, MHTheme.text);
    UIStackView *row = MHHStack(@[k, v], 8);
    row.alignment = UIStackViewAlignmentFirstBaseline;
    return row;
}

UIView *MHStatTile(NSString *label, NSString *value) {
    UIStackView *tile = MHCard(@[MHLabel(label, 12, UIFontWeightMedium, MHTheme.muted),
                                 MHLabel(value, 24, UIFontWeightBold, MHTheme.text)]);
    tile.spacing = 4;
    tile.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(12, 12, 12, 12);
    return tile;
}

UIView *MHCodeBlock(NSString *text) {
    UILabel *label = MHLabel(text, 12, UIFontWeightRegular, MHRGB(0xE2E8F0));
    label.font = [UIFont monospacedSystemFontOfSize:12 weight:UIFontWeightRegular];
    UIStackView *box = MHVStack(@[label], 0);
    box.layoutMarginsRelativeArrangement = YES;
    box.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(12, 12, 12, 12);
    box.backgroundColor = MHTheme.codeBackground;
    box.layer.cornerRadius = 10;
    return box;
}

UIView *MHEmpty(NSString *text) {
    UILabel *label = MHLabel(text, 15, UIFontWeightRegular, MHTheme.muted);
    label.textAlignment = NSTextAlignmentCenter;
    UIStackView *box = MHVStack(@[label], 0);
    box.layoutMarginsRelativeArrangement = YES;
    box.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(20, 8, 20, 8);
    return box;
}

UIView *MHDivider(void) {
    UIView *line = [[UIView alloc] init];
    line.backgroundColor = MHTheme.divider;
    [line.heightAnchor constraintEqualToConstant:1].active = YES;
    return line;
}

UISegmentedControl *MHSegmented(NSArray<NSString *> *items, NSInteger selected, void (^changed)(NSInteger index)) {
    UISegmentedControl *control = [[UISegmentedControl alloc] initWithItems:items];
    control.selectedSegmentIndex = selected;
    control.selectedSegmentTintColor = MHTheme.primary;
    [control setTitleTextAttributes:@{NSForegroundColorAttributeName: UIColor.whiteColor,
                                      NSFontAttributeName: [UIFont systemFontOfSize:13 weight:UIFontWeightSemibold]}
                           forState:UIControlStateSelected];
    [control setTitleTextAttributes:@{NSForegroundColorAttributeName: MHTheme.text,
                                      NSFontAttributeName: [UIFont systemFontOfSize:13]}
                           forState:UIControlStateNormal];
    [control addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
        changed(((UISegmentedControl *)a.sender).selectedSegmentIndex);
    }] forControlEvents:UIControlEventValueChanged];
    [control.heightAnchor constraintEqualToConstant:36].active = YES;
    return control;
}

static void MHStylePill(UIButton *button, BOOL on) {
    UIButtonConfiguration *config = button.configuration;
    config.baseForegroundColor = on ? UIColor.whiteColor : MHTheme.primary;
    config.background.backgroundColor = on ? MHTheme.primary : MHTheme.primarySoft;
    button.configuration = config;
    button.selected = on;
}

UIView *MHPillTabs(NSArray<NSString *> *items, NSInteger selected, void (^changed)(NSInteger index)) {
    UIStackView *row = MHHStack(@[], 8);
    NSMutableArray<UIButton *> *buttons = [NSMutableArray array];
    [items enumerateObjectsUsingBlock:^(NSString *title, NSUInteger index, BOOL *stop) {
        UIButtonConfiguration *config = [UIButtonConfiguration filledButtonConfiguration];
        config.cornerStyle = UIButtonConfigurationCornerStyleCapsule;
        config.contentInsets = NSDirectionalEdgeInsetsMake(8, 14, 8, 14);
        config.titleTextAttributesTransformer = ^NSDictionary *(NSDictionary *attributes) {
            NSMutableDictionary *copy = [attributes mutableCopy];
            copy[NSFontAttributeName] = [UIFont systemFontOfSize:15 weight:UIFontWeightSemibold];
            return copy;
        };
        config.title = title;
        UIButton *button = [UIButton buttonWithConfiguration:config primaryAction:nil];
        [buttons addObject:button];
        [button addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
            for (UIButton *other in buttons) MHStylePill(other, other == button);
            changed((NSInteger)index);
        }] forControlEvents:UIControlEventTouchUpInside];
        MHStylePill(button, (NSInteger)index == selected);
        [row addArrangedSubview:button];
    }];
    UIScrollView *scroll = [[UIScrollView alloc] init];
    scroll.showsHorizontalScrollIndicator = NO;
    row.translatesAutoresizingMaskIntoConstraints = NO;
    [scroll addSubview:row];
    [NSLayoutConstraint activateConstraints:@[
        [row.leadingAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.leadingAnchor],
        [row.trailingAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.trailingAnchor],
        [row.topAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.topAnchor],
        [row.bottomAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.bottomAnchor],
        [row.heightAnchor constraintEqualToAnchor:scroll.frameLayoutGuide.heightAnchor],
        [scroll.heightAnchor constraintEqualToConstant:40],
    ]];
    return scroll;
}

UIButton *MHMenuButton(NSArray<NSString *> *titles, NSInteger selected, void (^changed)(NSInteger index)) {
    UIButtonConfiguration *config = [UIButtonConfiguration plainButtonConfiguration];
    config.baseForegroundColor = MHTheme.text;
    config.background.backgroundColor = UIColor.whiteColor;
    config.background.strokeColor = MHTheme.border;
    config.background.strokeWidth = 1;
    config.background.cornerRadius = 10;
    config.image = [UIImage systemImageNamed:@"chevron.up.chevron.down"];
    config.imagePlacement = NSDirectionalRectEdgeTrailing;
    config.imagePadding = 6;
    config.contentInsets = NSDirectionalEdgeInsetsMake(10, 12, 10, 12);
    UIButton *button = [UIButton buttonWithConfiguration:config primaryAction:nil];
    button.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    __weak UIButton *weakButton = button;
    NSMutableArray *actions = [NSMutableArray array];
    [titles enumerateObjectsUsingBlock:^(NSString *title, NSUInteger index, BOOL *stop) {
        [actions addObject:[UIAction actionWithTitle:title image:nil identifier:nil handler:^(__kindof UIAction *a) {
            UIButtonConfiguration *c = weakButton.configuration;
            c.title = title;
            weakButton.configuration = c;
            changed((NSInteger)index);
        }]];
    }];
    button.menu = [UIMenu menuWithChildren:actions];
    button.showsMenuAsPrimaryAction = YES;
    UIButtonConfiguration *c = button.configuration;
    c.title = selected >= 0 && selected < (NSInteger)titles.count ? titles[selected] : @"Choose";
    button.configuration = c;
    [button.heightAnchor constraintGreaterThanOrEqualToConstant:46].active = YES;
    return button;
}

UIView *MHIconChip(NSString *symbol) {
    UIView *chip = [[UIView alloc] init];
    chip.backgroundColor = MHTheme.primary;
    chip.layer.cornerRadius = 12;
    UIImageView *icon = [[UIImageView alloc] initWithImage:[UIImage systemImageNamed:symbol]];
    icon.tintColor = UIColor.whiteColor;
    icon.contentMode = UIViewContentModeScaleAspectFit;
    icon.translatesAutoresizingMaskIntoConstraints = NO;
    [chip addSubview:icon];
    [NSLayoutConstraint activateConstraints:@[
        [chip.widthAnchor constraintEqualToConstant:48],
        [chip.heightAnchor constraintEqualToConstant:48],
        [icon.centerXAnchor constraintEqualToAnchor:chip.centerXAnchor],
        [icon.centerYAnchor constraintEqualToAnchor:chip.centerYAnchor],
        [icon.widthAnchor constraintEqualToConstant:24],
        [icon.heightAnchor constraintEqualToConstant:24],
    ]];
    return chip;
}
