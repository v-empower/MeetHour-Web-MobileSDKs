//
//  MHWebinarsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Webinars: the list and the schedule form. Needs the Webinar plan; without it the API's message is a warning.

#import "MHPages.h"

/// The room of a webinar row (room, meeting_id or schedule.room).
static NSString *MHRoomOf(NSDictionary *webinar) {
    return MHText(MHFirst(webinar, @[@"room", @"meeting_id"]) ?: MHObject(webinar, @[@"schedule"])[@"room"], @"");
}

@implementation MHWebinarsViewController

- (instancetype)init {
    return [super initWithTitle:@"Webinars" subtitle:@"Webinars with registration, panelists and an audience." icon:@"person.3.sequence"
                        methods:@[@"webinars.listWebinars", @"webinars.scheduleWebinar"]];
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    [self addContent:MHButton(@"Schedule a webinar", MHButtonStylePrimary, ^{ [weakSelf scheduleForm]; })];
    UIStackView *list = MHCard(@[MHEmpty(@"Loading…")]);
    [self addContent:list];
    [self run:@"webinars.listWebinars" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars listWebinars:@{} completion:done];
    } then:^(NSDictionary *result) {
        for (UIView *view in [list.arrangedSubviews copy]) [view removeFromSuperview];
        [list addArrangedSubview:MHTitle(@"Your webinars")];
        NSArray *webinars = MHList(result, @[@"schedules", @"webinars", @"meetings", @"items"]);
        if (webinars.count == 0) [list addArrangedSubview:MHEmpty(@"No webinars yet.")];
        for (NSDictionary *webinar in webinars) {
            NSDictionary *schedule = MHObject(webinar, @[@"schedule"]);
            NSString *room = MHRoomOf(webinar);
            NSString *title = MHText(MHFirst(webinar, @[@"topic", @"title"]) ?: MHFirst(schedule, @[@"topic", @"title"]), room);
            NSString *when = MHFormatWhen(MHFirst(webinar, @[@"startAt", @"start_time"]) ?: schedule[@"startAt"]);
            UIStackView *texts = MHVStack(@[MHLabel(title, 15, UIFontWeightSemibold, MHTheme.text), MHHint([NSString stringWithFormat:@"%@ · %@", room, when])], 2);
            [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
            [list addArrangedSubview:MHDivider()];
            [list addArrangedSubview:MHHStack(@[texts, MHSmallButton(@"Open", MHButtonStyleSecondary, ^{
                [weakSelf.navigationController pushViewController:[[MHWebinarDetailsViewController alloc] initWithRoom:room title:title] animated:YES];
            })], 8)];
        }
    } failed:^(NSError *error) {
        for (UIView *view in [list.arrangedSubviews copy]) [view removeFromSuperview];
        [list addArrangedSubview:MHEmpty([weakSelf isPlanError:error] ? @"Webinars need the Webinar plan." : @"Couldn't load webinars.")];
        [weakSelf showError:error];
    }];
}

/// Title, start, length, time zone, audience, registration and notify; the body follows the Flutter example.
- (void)scheduleForm {
    MHWeakSelf;
    UITextField *title = MHField(@"Title", nil);
    title.autocapitalizationType = UITextAutocapitalizationTypeSentences;
    UIDatePicker *start = [[UIDatePicker alloc] init];
    start.datePickerMode = UIDatePickerModeDateAndTime;
    start.preferredDatePickerStyle = UIDatePickerStyleCompact;
    start.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    start.date = [NSDate dateWithTimeIntervalSinceNow:86400];
    NSArray *lengths = @[@30, @60, @90, @120];
    __block NSInteger minutes = 60;
    UIButton *length = MHMenuButton(@[@"30 min", @"1 h", @"1 h 30 min", @"2 h"], 1, ^(NSInteger index) { minutes = [lengths[index] integerValue]; });
    UITextField *timezone = MHField(@"Time zone", NSTimeZone.localTimeZone.name);
    __block BOOL visitors = YES;
    __block BOOL notify = NO;
    NSArray *modes = @[@"none", @"page", @"external"];
    __block NSString *mode = @"none";
    UITextField *external = MHField(@"https://…", nil);
    external.keyboardType = UIKeyboardTypeURL;
    UITextField *capacity = MHField(@"Capacity (optional)", nil);
    capacity.keyboardType = UIKeyboardTypeNumberPad;
    UIButton *registration = MHMenuButton(@[@"No registration", @"Meet Hour registration page", @"External link"], 0, ^(NSInteger index) { mode = modes[index]; });
    NSArray *views = @[MHLabeled(@"Title", title), MHLabeled(@"Starts", start), MHLabeled(@"Length", length), MHLabeled(@"Time zone", timezone),
        MHSwitchRow(@"Audience joins as visitors (view only)", YES, ^(BOOL on) { visitors = on; }, NULL),
        MHLabeled(@"Registration", registration), MHLabeled(@"External registration URL", external), MHLabeled(@"Capacity", capacity),
        MHSwitchRow(@"Notify people", NO, ^(BOOL on) { notify = on; }, NULL),
        MHHint(@"Notify e-mails everyone with a role their link.")];
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:@"Schedule a webinar" saveTitle:@"Schedule" views:views onSave:^(MHSheetViewController *s) {
        if (title.text.length == 0) return;
        NSMutableDictionary *reg = [@{@"mode": mode} mutableCopy];
        if ([mode isEqualToString:@"external"]) reg[@"external_url"] = external.text ?: @"";
        if (![mode isEqualToString:@"none"] && MHInt(capacity.text, 0) > 0) reg[@"capacity"] = @(MHInt(capacity.text, 0));
        NSDictionary *params = @{
            @"topic": title.text,
            @"startAt": MHFormatDate(start.date, @"yyyy-MM-dd HH:mm"),
            @"endAt": MHFormatDate([start.date dateByAddingTimeInterval:minutes * 60], @"yyyy-MM-dd HH:mm"),
            @"timezone": timezone.text ?: @"",
            @"setup": @{@"visitors": @(visitors)},
            @"people": @[@{@"name": @"Audience link", @"role": @"visitor"}],
            @"registration": reg,
            @"notify": @(notify),
        };
        [s close];
        [weakSelf run:@"webinars.scheduleWebinar" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars scheduleWebinar:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Webinar scheduled."];
            [weakSelf refresh];
        }];
    }];
    [sheet presentFrom:self];
}

@end
