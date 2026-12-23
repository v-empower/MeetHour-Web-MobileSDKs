//
//  MHAnalyticsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHPages.h"

@interface MHAnalyticsViewController ()
@property (nonatomic, strong) NSDate *from;
@property (nonatomic, strong) NSDate *to;
@end

@implementation MHAnalyticsViewController

- (instancetype)init {
    self = [super initWithTitle:@"Analytics" subtitle:@"How your meetings are used." icon:@"chart.bar"
                        methods:@[@"analytics.usageAnalytics", @"analytics.listAnalytics", @"analytics.meetingAnalytics", @"analytics.meetingAnalyticsV13", @"analytics.meetingFeedback"]];
    _to = NSDate.date;
    _from = [_to dateByAddingTimeInterval:-30 * 86400];
    return self;
}

- (UIDatePicker *)datePicker:(NSDate *)date changed:(void (^)(NSDate *date))changed {
    UIDatePicker *picker = [[UIDatePicker alloc] init];
    picker.datePickerMode = UIDatePickerModeDate;
    picker.preferredDatePickerStyle = UIDatePickerStyleCompact;
    picker.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    picker.date = date;
    [picker addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) { changed(((UIDatePicker *)a.sender).date); }] forControlEvents:UIControlEventValueChanged];
    return picker;
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    UIStackView *range = MHHStack(@[MHLabeled(@"From", [self datePicker:self.from changed:^(NSDate *d) { weakSelf.from = d; }]),
                                    MHLabeled(@"To", [self datePicker:self.to changed:^(NSDate *d) { weakSelf.to = d; }])], 12);
    range.distribution = UIStackViewDistributionFillEqually;
    [self addContent:MHCard(@[MHTitle(@"Date range"), range, MHButton(@"Show", MHButtonStylePrimary, ^{ [weakSelf refresh]; })])];

    UIStackView *stats = MHHStack(@[MHStatTile(@"Meetings", @"…"), MHStatTile(@"Minutes", @"…"), MHStatTile(@"Participants", @"…")], 10);
    stats.distribution = UIStackViewDistributionFillEqually;
    stats.alignment = UIStackViewAlignmentFill;
    [self addContent:stats];
    UIStackView *meetings = MHCard(@[MHTitle(@"Per meeting"), MHEmpty(@"Loading…")]);
    UIStackView *feedback = MHCard(@[MHTitle(@"Feedback"), MHEmpty(@"Loading…")]);
    [self addContent:meetings];
    [self addContent:feedback];

    NSString *from = MHFormatDate(self.from, @"yyyy-MM-dd"), *to = MHFormatDate(self.to, @"yyyy-MM-dd");
    NSDictionary *usage = @{@"from_date": from, @"to_date": to};
    [self run:@"analytics.usageAnalytics" params:usage call:^(MeetHourClient *c, MHResultBlock done) {
        [c.analytics usageAnalytics:usage completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *u = MHObject(result, @[@"usage", @"data"]);
        NSArray *values = @[MHText(MHFirst(u, @[@"total_meetings", @"meetings", @"meetings_count"]), @"0"),
                            MHText(MHFirst(u, @[@"total_minutes", @"minutes", @"meeting_minutes"]), @"0"),
                            MHText(MHFirst(u, @[@"total_participants", @"participants", @"participants_count"]), @"0")];
        NSArray *labels = @[@"Meetings", @"Minutes", @"Participants"];
        for (UIView *tile in [stats.arrangedSubviews copy]) [tile removeFromSuperview];
        for (NSUInteger i = 0; i < 3; i++) [stats addArrangedSubview:MHStatTile(labels[i], values[i])];
    }];

    NSDictionary *listParams = @{@"limit": @20, @"page": @1};
    [self run:@"analytics.listAnalytics" params:listParams call:^(MeetHourClient *c, MHResultBlock done) {
        [c.analytics listAnalytics:listParams completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf fill:meetings title:@"Per meeting" rows:MHList(result, @[@"meeting_analytics", @"analytics", @"meetings"]) row:^UIView *(NSDictionary *row) {
            NSString *meetingId = MHText(row[@"meeting_id"], @"");
            NSString *detail = [NSString stringWithFormat:@"%@ · %@ participant(s) · %@ min", MHFormatWhen(MHFirst(row, @[@"meeting_date", @"start_time", @"created_at"])),
                                MHText(MHFirst(row, @[@"participants", @"total_participants", @"participants_count"]), @"—"),
                                MHText(MHFirst(row, @[@"duration", @"minutes", @"total_minutes"]), @"—")];
            UIStackView *texts = MHVStack(@[MHLabel(MHText(MHFirst(row, @[@"topic", @"meeting_name"]), meetingId), 15, UIFontWeightSemibold, MHTheme.text), MHHint(detail)], 2);
            [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
            if (!meetingId.length) return texts;
            return MHHStack(@[texts, MHSmallButton(@"Details", MHButtonStyleSecondary, ^{ [weakSelf details:meetingId]; })], 8);
        } empty:@"No meeting analytics yet."];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf fill:meetings title:@"Per meeting" rows:@[] row:nil empty:@"No meeting analytics."];
    }];

    NSDictionary *feedbackParams = @{@"from_date": from, @"to_date": to, @"limit": @20, @"page": @1};
    [self run:@"analytics.meetingFeedback" params:feedbackParams call:^(MeetHourClient *c, MHResultBlock done) {
        [c.analytics meetingFeedback:feedbackParams completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf fill:feedback title:@"Feedback" rows:MHList(result, @[@"feedback", @"ratings", @"feedbacks", @"meeting_feedback"]) row:^UIView *(NSDictionary *row) {
            NSString *rating = MHText(MHFirst(row, @[@"rating", @"stars", @"score"]), @"—");
            return MHVStack(@[MHLabel([NSString stringWithFormat:@"%@ · %@ ★", MHText(MHFirst(row, @[@"topic", @"meeting_name", @"meeting_id"]), @"Meeting"), rating], 15, UIFontWeightSemibold, MHTheme.text),
                              MHHint(MHText(MHFirst(row, @[@"comment", @"feedback", @"message"]), @"No comment."))], 2);
        } empty:@"No feedback in this range."];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf fill:feedback title:@"Feedback" rows:@[] row:nil empty:@"No feedback."];
    }];
}

- (void)fill:(UIStackView *)card title:(NSString *)title rows:(NSArray<NSDictionary *> *)rows row:(UIView * (^)(NSDictionary *))makeRow empty:(NSString *)empty {
    for (UIView *view in [card.arrangedSubviews copy]) [view removeFromSuperview];
    [card addArrangedSubview:MHTitle(title)];
    if (rows.count == 0) [card addArrangedSubview:MHEmpty(empty)];
    for (NSDictionary *row in rows) {
        [card addArrangedSubview:MHDivider()];
        [card addArrangedSubview:makeRow(row)];
    }
}

/// meetingAnalytics (v1.2) and meetingAnalyticsV13 (v1.3) side by side, as raw JSON.
- (void)details:(NSString *)meetingId {
    NSDictionary *params = @{@"meeting_id": meetingId};
    UIStackView *v12 = MHVStack(@[MHTitle(@"meetingAnalytics (v1.2)"), MHHint(@"Loading…")], 8);
    UIStackView *v13 = MHVStack(@[MHTitle(@"meetingAnalyticsV13 (v1.3)"), MHHint(@"Loading…")], 8);
    [[[MHSheetViewController alloc] initWithTitle:[NSString stringWithFormat:@"Meeting %@", meetingId] saveTitle:nil views:@[v12, v13] onSave:nil] presentFrom:self];
    void (^show)(UIStackView *, id) = ^(UIStackView *box, id content) {
        [box.arrangedSubviews.lastObject removeFromSuperview];
        [box addArrangedSubview:MHCodeBlock(MHPrettyJSON(content))];
    };
    [self run:@"analytics.meetingAnalytics" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.analytics meetingAnalytics:params completion:done];
    } then:^(NSDictionary *result) { show(v12, result); } failed:^(NSError *error) { show(v12, [MeetHourErrors messageOf:error]); }];
    [self run:@"analytics.meetingAnalyticsV13" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.analytics meetingAnalyticsV13:params completion:done];
    } then:^(NSDictionary *result) { show(v13, result); } failed:^(NSError *error) { show(v13, [MeetHourErrors messageOf:error]); }];
}

@end
