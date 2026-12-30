//
//  MHScheduleViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Schedule a meeting in four numbered sections (Basics, When, People, Meeting tools), or edit one. The body is the
//  same as the web examples send (Web/Javascript/Generic-Javascript/js/pages.js, scheduleBody).

#import "MHPages.h"

static NSArray<NSNumber *> *MHDurations(void) {
    return @[@15, @30, @45, @60, @90, @120, @180, @240];
}

@interface MHScheduleViewController ()
@property (nonatomic, copy, nullable) NSString *editId;
@property (nonatomic, strong) UITextField *nameField;
@property (nonatomic, strong) UITextField *passcodeField;
@property (nonatomic, strong) UITextView *agendaView;
@property (nonatomic, strong) UIDatePicker *startPicker;
@property (nonatomic) NSInteger durationMinutes;
@property (nonatomic, copy) NSString *timezone;
@property (nonatomic, strong) UIButton *timezoneButton;
@property (nonatomic, copy) NSArray<NSString *> *timezones;
@property (nonatomic, copy) NSString *recurrence;       // none | daily | weekly | monthly
@property (nonatomic, strong) UITextField *intervalField;
@property (nonatomic, strong) NSMutableSet<NSNumber *> *weekdays; // 1 = Sunday … 7 = Saturday
@property (nonatomic) BOOL endByCount;
@property (nonatomic, strong) UIDatePicker *endPicker;
@property (nonatomic, strong) UITextField *timesField;
@property (nonatomic, strong) UIStackView *recurrenceDetails;
@property (nonatomic, copy) NSArray<NSDictionary *> *contacts;
@property (nonatomic, strong) NSMutableArray *attend;
@property (nonatomic, strong) NSMutableArray *hostusers;
@property (nonatomic, strong) UILabel *peopleSummary;
@property (nonatomic, strong) NSMutableSet<NSString *> *options;   // ALLOW_GUEST, ENABLE_LOBBY, JOIN_ANYTIME, WHITE_BOARD, LIVEPAD
@property (nonatomic, strong) NSMutableSet<NSString *> *shareTools; // presentation_mode, share_audio, share_video
@property (nonatomic, copy) NSString *storage;
@property (nonatomic) BOOL sendInvite;
@property (nonatomic, strong) UIButton *saveButton;
@end

@implementation MHScheduleViewController

- (instancetype)init {
    return [self initWithMeetingId:nil];
}

- (instancetype)initWithMeetingId:(NSString *)meetingId {
    self = [super initWithTitle:meetingId ? @"Edit meeting" : @"Schedule" subtitle:@"Create a meeting now, or schedule one for later." icon:@"plus.circle"
                        methods:@[@"utility.getTimezones", @"contacts.listContacts", @"meetings.scheduleMeeting", @"meetings.editMeeting", @"meetings.viewMeeting"]];
    _editId = [meetingId copy];
    [self resetValues];
    return self;
}

/// Defaults as in the web examples: an hour from now, 60 minutes, guests and join anytime allowed, all tools on.
- (void)resetValues {
    self.durationMinutes = 60;
    self.timezone = NSTimeZone.localTimeZone.name;
    self.recurrence = @"none";
    self.weekdays = [NSMutableSet set];
    self.endByCount = NO;
    self.attend = [NSMutableArray array];
    self.hostusers = [NSMutableArray array];
    self.options = [NSMutableSet setWithArray:@[@"ALLOW_GUEST", @"JOIN_ANYTIME", @"WHITE_BOARD", @"LIVEPAD"]];
    self.shareTools = [NSMutableSet setWithArray:@[@"presentation_mode", @"share_audio", @"share_video"]];
    self.storage = @"";
    self.sendInvite = YES;
    self.timezones = @[];
    self.contacts = @[];
}

- (void)refresh {
    [self clearContent];
    [self buildForm:nil];
    MHWeakSelf;
    [self run:@"utility.getTimezones" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.utility getTimezones:@{} completion:done];
    } then:^(NSDictionary *result) {
        NSMutableOrderedSet *zones = [NSMutableOrderedSet orderedSet];
        for (NSDictionary *zone in MHList(result, @[@"timezones"])) {
            NSString *value = MHText(zone[@"value"], @"");
            if (value.length) [zones addObject:value];
        }
        weakSelf.timezones = [zones.array sortedArrayUsingSelector:@selector(caseInsensitiveCompare:)];
    }];
    NSDictionary *params = @{@"limit": @100, @"page": @1, @"exclude_hosts": @0};
    [self run:@"contacts.listContacts" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.contacts listContacts:params completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.contacts = MHList(result, @[@"contacts"]);
        [weakSelf updatePeopleSummary];
    }];
    if (self.editId) {
        NSDictionary *view = @{@"meeting_id": self.editId};
        [self run:@"meetings.viewMeeting" params:view call:^(MeetHourClient *c, MHResultBlock done) {
            [c.meetings viewMeeting:view completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf clearContent];
            [weakSelf buildForm:MHObject(result, @[@"meeting"])];
        }];
    }
}

#pragma mark - Form

- (void)buildForm:(nullable NSDictionary *)meeting {
    if (meeting) [self fillFrom:meeting];
    [self addContent:[self basicsSection:meeting]];
    [self addContent:[self whenSection:meeting]];
    [self addContent:[self peopleSection]];
    [self addContent:[self toolsSection]];
    MHWeakSelf;
    self.saveButton = MHButton(self.editId ? @"Save changes" : @"Schedule meeting", MHButtonStylePrimary, ^{ [weakSelf save]; });
    [self addContent:self.saveButton];
}

- (void)fillFrom:(NSDictionary *)meeting {
    NSDictionary *settings = MHDictionary(meeting[@"settings"] ?: meeting[@"meeting_settings"]);
    [self.options removeAllObjects];
    for (NSString *key in @[@"ALLOW_GUEST", @"ENABLE_LOBBY", @"JOIN_ANYTIME", @"WHITE_BOARD", @"LIVEPAD"]) {
        if (MHBool(settings[key])) [self.options addObject:key];
    }
    [self.shareTools removeAllObjects];
    for (NSString *key in @[@"presentation_mode", @"share_audio", @"share_video"]) {
        id value = settings[key.uppercaseString];
        if (!value || value == NSNull.null || MHBool(value)) [self.shareTools addObject:key];
    }
    self.timezone = MHText(meeting[@"timezone"], self.timezone);
    NSArray *parts = [MHText(meeting[@"duration"], @"1:00") componentsSeparatedByString:@":"];
    self.durationMinutes = MAX(15, MHInt(parts.firstObject, 1) * 60 + (parts.count > 1 ? MHInt(parts[1], 0) : 0));
    NSString *type = MHText(MHFirst(meeting, @[@"recurring_type", @"recurrence_type"]), @"none").lowercaseString;
    self.recurrence = [@[@"daily", @"weekly", @"monthly"] containsObject:type] ? type : @"none";
    for (NSString *day in [MHText(meeting[@"weekly_days"], @"") componentsSeparatedByString:@","]) {
        if (MHInt(day, 0) > 0) [self.weekdays addObject:@(MHInt(day, 0))];
    }
    self.endByCount = MHInt(meeting[@"end_times"], 0) > 0 && !MHFirst(meeting, @[@"end_date_time"]);
}

- (UIView *)sectionTitle:(NSString *)number title:(NSString *)title {
    UILabel *badge = MHLabel(number, 13, UIFontWeightBold, UIColor.whiteColor);
    badge.textAlignment = NSTextAlignmentCenter;
    badge.backgroundColor = MHTheme.primary;
    badge.layer.cornerRadius = 12;
    badge.clipsToBounds = YES;
    [badge.widthAnchor constraintEqualToConstant:24].active = YES;
    [badge.heightAnchor constraintEqualToConstant:24].active = YES;
    return MHHStack(@[badge, MHTitle(title), [[UIView alloc] init]], 10);
}

- (UIView *)basicsSection:(NSDictionary *)meeting {
    self.nameField = MHField(@"Meeting name", MHText(MHFirst(meeting, @[@"topic", @"meeting_name"]), @""));
    self.nameField.autocapitalizationType = UITextAutocapitalizationTypeSentences;
    NSString *passcode = MHText(meeting[@"passcode"], [NSString stringWithFormat:@"%u", 100000 + arc4random_uniform(900000)]);
    self.passcodeField = MHField(@"Passcode", passcode);
    self.agendaView = MHTextArea(MHText(meeting[@"agenda"], @""), 80);
    return MHCard(@[[self sectionTitle:@"1" title:@"Basics"], MHLabeled(@"Meeting name", self.nameField),
                    MHLabeled(@"Passcode", self.passcodeField), MHLabeled(@"Agenda (optional)", self.agendaView)]);
}

- (UIView *)whenSection:(NSDictionary *)meeting {
    MHWeakSelf;
    self.startPicker = [[UIDatePicker alloc] init];
    self.startPicker.datePickerMode = UIDatePickerModeDateAndTime;
    self.startPicker.preferredDatePickerStyle = UIDatePickerStyleCompact;
    self.startPicker.tintColor = MHTheme.primary;
    self.startPicker.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    NSDate *start = MHParseDate(meeting[@"start_time"]);
    if (!start) {
        // The next full hour.
        NSDateComponents *parts = [NSCalendar.currentCalendar components:NSCalendarUnitYear | NSCalendarUnitMonth | NSCalendarUnitDay | NSCalendarUnitHour fromDate:[NSDate dateWithTimeIntervalSinceNow:3600]];
        start = [NSCalendar.currentCalendar dateFromComponents:parts];
    }
    self.startPicker.date = start;

    NSMutableArray *durationTitles = [NSMutableArray array];
    NSInteger selectedDuration = 3;
    for (NSNumber *minutes in MHDurations()) {
        if (minutes.integerValue == self.durationMinutes) selectedDuration = (NSInteger)durationTitles.count;
        [durationTitles addObject:MHFormatDuration([NSString stringWithFormat:@"%ld:%02ld", (long)minutes.integerValue / 60, (long)minutes.integerValue % 60])];
    }
    UIButton *duration = MHMenuButton(durationTitles, selectedDuration, ^(NSInteger index) {
        weakSelf.durationMinutes = MHDurations()[index].integerValue;
    });

    self.timezoneButton = MHButton(self.timezone, MHButtonStyleSecondary, ^{ [weakSelf pickTimezone]; });
    self.timezoneButton.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;

    NSArray *kinds = @[@"none", @"daily", @"weekly", @"monthly"];
    UIButton *repeats = MHMenuButton(@[@"Does not repeat", @"Daily", @"Weekly", @"Monthly"], (NSInteger)[kinds indexOfObject:self.recurrence], ^(NSInteger index) {
        weakSelf.recurrence = kinds[index];
        [weakSelf renderRecurrence];
    });
    self.recurrenceDetails = MHVStack(@[], 10);
    self.intervalField = MHField(@"Every", MHText(meeting[@"repeat_interval"], @"1"));
    self.intervalField.keyboardType = UIKeyboardTypeNumberPad;
    self.endPicker = [[UIDatePicker alloc] init];
    self.endPicker.datePickerMode = UIDatePickerModeDate;
    self.endPicker.preferredDatePickerStyle = UIDatePickerStyleCompact;
    self.endPicker.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    self.endPicker.date = MHParseDate(meeting[@"end_date_time"]) ?: [start dateByAddingTimeInterval:30 * 86400];
    self.timesField = MHField(@"Times", MHText(meeting[@"end_times"], @"5"));
    self.timesField.keyboardType = UIKeyboardTypeNumberPad;
    [self renderRecurrence];

    return MHCard(@[[self sectionTitle:@"2" title:@"When"], MHLabeled(@"Starts", self.startPicker), MHLabeled(@"Duration", duration),
                    MHLabeled(@"Time zone", self.timezoneButton), MHLabeled(@"Repeats", repeats), self.recurrenceDetails]);
}

- (void)renderRecurrence {
    for (UIView *view in [self.recurrenceDetails.arrangedSubviews copy]) [view removeFromSuperview];
    self.recurrenceDetails.hidden = [self.recurrence isEqualToString:@"none"];
    if (self.recurrenceDetails.hidden) return;
    MHWeakSelf;
    NSString *unit = @{@"daily": @"days", @"weekly": @"weeks", @"monthly": @"months"}[self.recurrence];
    [self.recurrenceDetails addArrangedSubview:MHLabeled([NSString stringWithFormat:@"Every (%@)", unit], self.intervalField)];
    if ([self.recurrence isEqualToString:@"weekly"]) {
        NSMutableArray *chips = [NSMutableArray array];
        [@[@"S", @"M", @"T", @"W", @"T", @"F", @"S"] enumerateObjectsUsingBlock:^(NSString *letter, NSUInteger index, BOOL *stop) {
            NSNumber *day = @(index + 1);
            [chips addObject:[self chip:letter on:[self.weekdays containsObject:day] tone:MHToneInfo toggled:^(BOOL on) {
                if (on) [weakSelf.weekdays addObject:day]; else [weakSelf.weekdays removeObject:day];
            }]];
        }];
        UIStackView *row = MHHStack(chips, 6);
        row.distribution = UIStackViewDistributionFillEqually;
        [self.recurrenceDetails addArrangedSubview:MHLabeled(@"On (Sun–Sat)", row)];
    } else if ([self.recurrence isEqualToString:@"monthly"]) {
        [self.recurrenceDetails addArrangedSubview:MHHint(@"Monthly meetings repeat on the same day of the month as the start date.")];
    }
    UIButton *endBy = MHMenuButton(@[@"On a date", @"After a number of times"], self.endByCount ? 1 : 0, ^(NSInteger index) {
        weakSelf.endByCount = index == 1;
        [weakSelf renderRecurrence];
    });
    [self.recurrenceDetails addArrangedSubview:MHLabeled(@"Ends", endBy)];
    [self.recurrenceDetails addArrangedSubview:self.endByCount ? MHLabeled(@"Times", self.timesField) : MHLabeled(@"End date", self.endPicker)];
}

- (UIView *)peopleSection {
    MHWeakSelf;
    self.peopleSummary = MHHint(@"");
    [self updatePeopleSummary];
    UIStackView *buttons = MHHStack(@[
        MHButton(@"Participants", MHButtonStyleSecondary, ^{ [weakSelf pickPeople:weakSelf.attend title:@"Participants"]; }),
        MHButton(@"Moderators", MHButtonStyleSecondary, ^{ [weakSelf pickPeople:weakSelf.hostusers title:@"Moderators"]; }),
    ], 10);
    buttons.distribution = UIStackViewDistributionFillEqually;
    return MHCard(@[[self sectionTitle:@"3" title:@"People"], MHHint(@"Invite contacts as participants, or make them moderators."), buttons, self.peopleSummary]);
}

- (void)updatePeopleSummary {
    self.peopleSummary.text = [NSString stringWithFormat:@"%lu participant(s), %lu moderator(s) selected. %lu contact(s) available.",
                               (unsigned long)self.attend.count, (unsigned long)self.hostusers.count, (unsigned long)self.contacts.count];
}

- (UIView *)toolsSection {
    MHWeakSelf;
    UIView * (^toggle)(NSString *, NSString *, NSMutableSet *, MHTone) = ^UIView *(NSString *title, NSString *key, NSMutableSet *set, MHTone tone) {
        return [weakSelf chip:title on:[set containsObject:key] tone:tone toggled:^(BOOL on) {
            if (on) [set addObject:key]; else [set removeObject:key];
        }];
    };
    UIStackView *row1 = MHHStack(@[toggle(@"Whiteboard", @"WHITE_BOARD", self.options, MHToneInfo), toggle(@"LivePad", @"LIVEPAD", self.options, MHToneInfo),
                                   toggle(@"Presentation mode", @"presentation_mode", self.shareTools, MHToneWarning), [[UIView alloc] init]], 8);
    UIStackView *row2 = MHHStack(@[toggle(@"Share audio", @"share_audio", self.shareTools, MHToneSuccess),
                                   toggle(@"Share video", @"share_video", self.shareTools, MHToneSuccess), [[UIView alloc] init]], 8);
    UIStackView *row3 = MHHStack(@[toggle(@"Guest join", @"ALLOW_GUEST", self.options, MHToneViolet), toggle(@"Lobby", @"ENABLE_LOBBY", self.options, MHToneViolet),
                                   toggle(@"Join anytime", @"JOIN_ANYTIME", self.options, MHToneViolet), [[UIView alloc] init]], 8);
    NSArray *storages = @[@"", @"Local", @"Dropbox", @"OneDrive", @"Custom"];
    UIButton *storage = MHMenuButton(@[@"Account default", @"Meet Hour cloud", @"Dropbox", @"OneDrive", @"Custom storage"],
                                     MAX(0, (NSInteger)[storages indexOfObject:self.storage]), ^(NSInteger index) {
        weakSelf.storage = storages[index];
    });
    UIView *invite = MHSwitchRow(@"Send calendar invite", self.sendInvite, ^(BOOL on) { weakSelf.sendInvite = on; }, NULL);
    return MHCard(@[[self sectionTitle:@"4" title:@"Meeting tools"], row1, row2, row3,
                    MHHint(@"Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video."),
                    MHLabeled(@"Recording storage", storage), invite]);
}

/// A 28 pt toggle chip in a tone's colours.
- (UIButton *)chip:(NSString *)title on:(BOOL)on tone:(MHTone)tone toggled:(void (^)(BOOL on))toggled {
    UIButtonConfiguration *config = [UIButtonConfiguration plainButtonConfiguration];
    config.title = title;
    config.cornerStyle = UIButtonConfigurationCornerStyleCapsule;
    config.contentInsets = NSDirectionalEdgeInsetsMake(4, 10, 4, 10);
    config.titleTextAttributesTransformer = ^NSDictionary<NSAttributedStringKey, id> *(NSDictionary<NSAttributedStringKey, id> *attributes) {
        NSMutableDictionary *copy = [attributes mutableCopy];
        copy[NSFontAttributeName] = [UIFont systemFontOfSize:13 weight:UIFontWeightSemibold];
        return copy;
    };
    UIButton *button = [UIButton buttonWithConfiguration:config primaryAction:nil];
    button.changesSelectionAsPrimaryAction = YES;
    button.selected = on;
    button.configurationUpdateHandler = ^(UIButton *b) {
        UIButtonConfiguration *c = b.configuration;
        c.background.backgroundColor = b.isSelected ? [MHTheme softColorForTone:tone] : UIColor.whiteColor;
        c.baseForegroundColor = b.isSelected ? [MHTheme strongColorForTone:tone] : MHTheme.muted;
        c.background.strokeColor = b.isSelected ? [MHTheme strongColorForTone:tone] : MHTheme.border;
        c.background.strokeWidth = 1;
        c.image = b.isSelected ? [UIImage systemImageNamed:@"checkmark"] : nil;
        c.imagePadding = 4;
        c.preferredSymbolConfigurationForImage = [UIImageSymbolConfiguration configurationWithPointSize:10 weight:UIImageSymbolWeightBold];
        b.configuration = c;
    };
    [button addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) { toggled(((UIButton *)a.sender).isSelected); }]
     forControlEvents:UIControlEventPrimaryActionTriggered];
    [button.heightAnchor constraintGreaterThanOrEqualToConstant:28].active = YES;
    button.accessibilityLabel = title;
    return button;
}

#pragma mark - Pickers

- (void)pickTimezone {
    NSArray *zones = self.timezones.count ? self.timezones : [NSTimeZone.knownTimeZoneNames sortedArrayUsingSelector:@selector(compare:)];
    NSUInteger current = [zones indexOfObject:self.timezone];
    MHWeakSelf;
    MHChoiceViewController *picker = [[MHChoiceViewController alloc] initWithTitle:@"Time zone" items:zones
                                                                          selected:current == NSNotFound ? [NSIndexSet indexSet] : [NSIndexSet indexSetWithIndex:current]
                                                                          multiple:NO completion:^(NSIndexSet *selected) {
        if (selected.count == 0) return;
        weakSelf.timezone = zones[selected.firstIndex];
        UIButtonConfiguration *config = weakSelf.timezoneButton.configuration;
        config.title = weakSelf.timezone;
        weakSelf.timezoneButton.configuration = config;
    }];
    [picker presentFrom:self];
}

- (void)pickPeople:(NSMutableArray *)target title:(NSString *)title {
    if (self.contacts.count == 0) {
        [self toast:@"No contacts yet. Add some on the Contacts page."];
        return;
    }
    NSMutableArray *names = [NSMutableArray array];
    NSMutableIndexSet *selected = [NSMutableIndexSet indexSet];
    [self.contacts enumerateObjectsUsingBlock:^(NSDictionary *contact, NSUInteger index, BOOL *stop) {
        [names addObject:[NSString stringWithFormat:@"%@ · %@", MHPersonName(contact), MHText(contact[@"email"], @"")]];
        if ([target containsObject:@(MHInt(contact[@"id"], 0))]) [selected addIndex:index];
    }];
    MHWeakSelf;
    MHChoiceViewController *picker = [[MHChoiceViewController alloc] initWithTitle:title items:names selected:selected multiple:YES completion:^(NSIndexSet *chosen) {
        [target removeAllObjects];
        [chosen enumerateIndexesUsingBlock:^(NSUInteger index, BOOL *stop) {
            [target addObject:@(MHInt(weakSelf.contacts[index][@"id"], 0))];
        }];
        [weakSelf updatePeopleSummary];
    }];
    [picker presentFrom:self];
}

#pragma mark - Save

- (NSDictionary *)body {
    NSDate *start = self.startPicker.date;
    NSMutableDictionary *body = [@{
        @"meeting_name": [self.nameField.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet] ?: @"",
        @"passcode": [self.passcodeField.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet] ?: @"",
        @"agenda": self.agendaView.text ?: @"",
        @"meeting_date": MHFormatDate(start, @"dd-MM-yyyy"),
        @"meeting_time": MHFormatDate(start, @"hh:mm"),
        @"meeting_meridiem": MHFormatDate(start, @"a"),
        @"duration_hr": @(self.durationMinutes / 60),
        @"duration_min": @(self.durationMinutes % 60),
        @"timezone": self.timezone,
        @"attend": [self.attend copy],
        @"hostusers": [self.hostusers copy],
        @"options": [self.options.allObjects sortedArrayUsingSelector:@selector(compare:)],
        @"presentation_mode": @([self.shareTools containsObject:@"presentation_mode"] ? 1 : 0),
        @"share_audio": @([self.shareTools containsObject:@"share_audio"] ? 1 : 0),
        @"share_video": @([self.shareTools containsObject:@"share_video"] ? 1 : 0),
        @"send_calendar_invite": @(self.sendInvite ? 1 : 0),
        @"is_show_portal": @1,
    } mutableCopy];
    if (self.storage.length) body[@"default_recording_storage"] = self.storage;
    // The API treats the presence of is_recurring as "recurring", so it is only sent for a series.
    if (![self.recurrence isEqualToString:@"none"]) {
        body[@"is_recurring"] = @1;
        body[@"recurring_type"] = self.recurrence;
        body[@"repeat_interval"] = @(MAX(1, MHInt(self.intervalField.text, 1)));
        if ([self.recurrence isEqualToString:@"weekly"]) {
            body[@"weeklyWeekDays"] = [self.weekdays.allObjects sortedArrayUsingSelector:@selector(compare:)];
        }
        if ([self.recurrence isEqualToString:@"monthly"]) {
            body[@"monthlyBy"] = @"BYMONTHDAY";
            body[@"monthlyByDay"] = @([NSCalendar.currentCalendar component:NSCalendarUnitDay fromDate:start]);
        }
        if (self.endByCount) {
            body[@"endBy"] = @"END_TIMES";
            body[@"end_times"] = @(MAX(1, MHInt(self.timesField.text, 1)));
        } else {
            body[@"endBy"] = @"END_DATETIME";
            body[@"end_date_time"] = MHFormatDate(self.endPicker.date, @"yyyy-MM-dd");
        }
    }
    if (self.editId) body[@"meeting_id"] = self.editId;
    return body;
}

- (void)save {
    [self.view endEditing:YES];
    [self clearAlerts];
    NSDictionary *body = [self body];
    if ([body[@"meeting_name"] length] == 0) {
        [self showMessage:@"Enter a meeting name." tone:MHToneDanger];
        return;
    }
    if ([self.recurrence isEqualToString:@"weekly"] && self.weekdays.count == 0) {
        [self showMessage:@"Choose at least one weekday." tone:MHToneDanger];
        return;
    }
    self.saveButton.enabled = NO;
    MHWeakSelf;
    BOOL editing = self.editId != nil;
    [self run:editing ? @"meetings.editMeeting" : @"meetings.scheduleMeeting" params:body call:^(MeetHourClient *c, MHResultBlock done) {
        if (editing) [c.meetings editMeeting:body completion:done]; else [c.meetings scheduleMeeting:body completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.saveButton.enabled = YES;
        [weakSelf showCreated:MHObject(result, @[@"meeting", @"data"]) body:body];
    } failed:^(NSError *error) {
        weakSelf.saveButton.enabled = YES;
        [weakSelf showError:error];
        NSDictionary *fields = error.userInfo[MeetHourErrors.fieldErrorsKey];
        [fields enumerateKeysAndObjectsUsingBlock:^(NSString *field, id messages, BOOL *stop) {
            NSString *text = [messages isKindOfClass:NSArray.class] ? [messages componentsJoinedByString:@" "] : MHText(messages, @"");
            [weakSelf showMessage:[NSString stringWithFormat:@"%@: %@", field, text] tone:MHToneDanger];
        }];
    }];
}

/// "Meeting created" with the details and how to join.
- (void)showCreated:(NSDictionary *)meeting body:(NSDictionary *)body {
    NSString *meetingId = MHText(meeting[@"meeting_id"], self.editId ?: @"");
    NSString *joinURL = MHText(MHFirst(meeting, @[@"joinURL", @"join_url", @"meeting_link"]), @"");
    UIImageView *check = [[UIImageView alloc] initWithImage:[UIImage systemImageNamed:@"checkmark.circle.fill"]];
    check.tintColor = [MHTheme strongColorForTone:MHToneSuccess];
    check.contentMode = UIViewContentModeScaleAspectFit;
    [check.heightAnchor constraintEqualToConstant:44].active = YES;
    MHWeakSelf;
    __block __weak MHSheetViewController *sheet;
    NSArray *views = @[
        check,
        MHTitle(self.editId ? @"Meeting saved" : @"Meeting created"),
        MHKeyValue(@"Meeting name", MHText(MHFirst(meeting, @[@"topic", @"meeting_name"]), body[@"meeting_name"])),
        MHKeyValue(@"Meeting ID", meetingId),
        MHKeyValue(@"Passcode", MHText(MHFirst(meeting, @[@"passcode", @"pcode"]), body[@"passcode"])),
        MHKeyValue(@"Join link", joinURL),
        MHButton(@"Join now", MHButtonStylePrimary, ^{
            [sheet close];
            [MHSession.shared requestJoin:[MHJoinRequest requestWithMeetingId:meetingId jwt:nil pcode:nil label:nil]];
        }),
        MHButton(@"Copy join link", MHButtonStyleSecondary, ^{ UIPasteboard.generalPasteboard.string = joinURL.length ? joinURL : meetingId; }),
        MHButton(@"Done", MHButtonStyleLink, ^{
            [sheet close];
            if (weakSelf.editId) [weakSelf.navigationController popViewControllerAnimated:YES];
        }),
    ];
    MHSheetViewController *created = [[MHSheetViewController alloc] initWithTitle:@"Choose how to join" saveTitle:nil views:views onSave:nil];
    sheet = created;
    [created presentFrom:self];
    if (!self.editId) {
        [self resetValues];
        [self refresh];
    }
}

@end
