//
//  MHAccountViewControllers.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Subscription (plan, features, billing actions behind a confirm) and Notifications (inbox, settings).

#import "MHPages.h"

@implementation MHSubscriptionViewController

- (instancetype)init {
    return [super initWithTitle:@"Subscription" subtitle:@"Your plan, licences and billing." icon:@"creditcard"
                        methods:@[@"subscriptions.mySubscription", @"account.getCurrentSubscriptionFeatures", @"subscriptions.listUserSubscriptions",
                                  @"subscriptions.refundPreview", @"subscriptions.updateLicenceQuantity", @"subscriptions.pauseSubscription",
                                  @"subscriptions.resumeSubscription", @"subscriptions.cancelSubscription", @"subscriptions.cancelScheduledChange",
                                  @"subscriptions.switchSubscription"]];
}

- (void)refresh {
    [self clearContent];
    [self showMessage:@"These actions change real billing. Each one asks first and says what happens." tone:MHToneWarning];
    UIStackView *plan = MHCard(@[MHEmpty(@"Loading…")]);
    UIStackView *features = MHCard(@[MHTitle(@"Features"), MHHint(@"Loading…")]);
    UIStackView *change = MHCard(@[]);
    UIStackView *refund = MHCard(@[MHTitle(@"Refund preview"), MHHint(@"Loading…")]);
    for (UIView *view in @[plan, features, change, refund]) [self addContent:view];
    MHWeakSelf;
    __block NSDictionary *subscription = @{};
    __block NSArray *subscriptions = @[];
    [self run:@"subscriptions.mySubscription" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.subscriptions mySubscription:@{} completion:done];
    } then:^(NSDictionary *result) {
        subscription = MHObject(result, @[@"subscription"]);
        [weakSelf renderPlan:plan subscription:subscription];
        [weakSelf renderChange:change subscription:subscription subscriptions:subscriptions];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        for (UIView *view in [plan.arrangedSubviews copy]) [view removeFromSuperview];
        [plan addArrangedSubview:MHEmpty(@"The subscription couldn't be read.")];
        [weakSelf renderChange:change subscription:subscription subscriptions:subscriptions];
    }];
    [self run:@"account.getCurrentSubscriptionFeatures" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.account getCurrentSubscriptionFeatures:@{} completion:done];
    } then:^(NSDictionary *result) {
        for (UIView *view in [features.arrangedSubviews copy]) [view removeFromSuperview];
        [features addArrangedSubview:MHTitle(@"Features")];
        id list = result[@"features"] ?: MHObject(result, @[@"features"]);
        if ([list isKindOfClass:NSArray.class]) {
            for (id item in list) {
                NSString *name = [item isKindOfClass:NSDictionary.class] ? MHText(MHFirst(item, @[@"name", @"feature"]), @"—") : MHText(item, @"—");
                NSString *value = [item isKindOfClass:NSDictionary.class] ? MHText(item[@"value"], @"Included") : @"Included";
                [features addArrangedSubview:MHKeyValue(name, value)];
            }
        } else if ([list isKindOfClass:NSDictionary.class]) {
            for (NSString *key in [[list allKeys] sortedArrayUsingSelector:@selector(compare:)]) {
                id value = list[key];
                if ([value isKindOfClass:NSDictionary.class] || [value isKindOfClass:NSArray.class]) continue;
                [features addArrangedSubview:MHKeyValue(key, MHText(value, @"—"))];
            }
        }
        if (features.arrangedSubviews.count == 1) [features addArrangedSubview:MHHint(@"No feature list returned.")];
    } failed:^(NSError *error) {
        [features.arrangedSubviews.lastObject removeFromSuperview];
        [features addArrangedSubview:MHHint([MeetHourErrors messageOf:error])];
    }];
    [self run:@"subscriptions.listUserSubscriptions" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.subscriptions listUserSubscriptions:@{} completion:done];
    } then:^(NSDictionary *result) {
        subscriptions = MHList(result, @[@"subscriptions", @"user_subscriptions"]);
        [weakSelf renderChange:change subscription:subscription subscriptions:subscriptions];
    } failed:^(NSError *error) {}];
    [self run:@"subscriptions.refundPreview" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.subscriptions refundPreview:@{} completion:done];
    } then:^(NSDictionary *result) {
        [refund.arrangedSubviews.lastObject removeFromSuperview];
        [refund addArrangedSubview:MHCodeBlock(MHPrettyJSON(result))];
    } failed:^(NSError *error) {
        [refund.arrangedSubviews.lastObject removeFromSuperview];
        [refund addArrangedSubview:MHHint([MeetHourErrors messageOf:error])];
    }];
}

- (void)renderPlan:(UIStackView *)card subscription:(NSDictionary *)s {
    for (UIView *view in [card.arrangedSubviews copy]) [view removeFromSuperview];
    NSString *status = MHText(MHFirst(s, @[@"status", @"subscription_status"]), @"—");
    [card addArrangedSubview:MHHStack(@[MHTitle(MHText(MHFirst(s, @[@"plan_name", @"name", @"plan"]), @"Plan")),
                                        MHBadge(status, [status.lowercaseString isEqualToString:@"active"] ? MHToneSuccess : MHToneMuted)], 8)];
    [card addArrangedSubview:MHKeyValue(@"Subscription ID", MHText(MHFirst(s, @[@"subscription_id", @"id"]), @""))];
    [card addArrangedSubview:MHKeyValue(@"Licences", MHText(MHFirst(s, @[@"quantity", @"licence_quantity", @"licenses", @"total_licenses"]), @""))];
    [card addArrangedSubview:MHKeyValue(@"Renews", MHText(MHFirst(s, @[@"next_billing_date", @"renews_at", @"end_date", @"expiry_date"]), @""))];
    [card addArrangedSubview:MHKeyValue(@"Price", MHText(MHFirst(s, @[@"price", @"amount"]), @""))];
}

- (void)renderChange:(UIStackView *)card subscription:(NSDictionary *)s subscriptions:(NSArray<NSDictionary *> *)subscriptions {
    for (UIView *view in [card.arrangedSubviews copy]) [view removeFromSuperview];
    MHWeakSelf;
    [card addArrangedSubview:MHTitle(@"Change")];

    __block NSInteger quantity = MAX(1, MHInt(MHFirst(s, @[@"quantity", @"licence_quantity", @"licenses", @"total_licenses"]), 1));
    UILabel *quantityLabel = MHLabel([NSString stringWithFormat:@"%ld licence(s)", (long)quantity], 15, UIFontWeightMedium, MHTheme.text);
    UIStepper *stepper = [[UIStepper alloc] init];
    stepper.minimumValue = 1;
    stepper.maximumValue = 500;
    stepper.value = quantity;
    [stepper addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
        quantity = (NSInteger)((UIStepper *)a.sender).value;
        quantityLabel.text = [NSString stringWithFormat:@"%ld licence(s)", (long)quantity];
    }] forControlEvents:UIControlEventValueChanged];
    [card addArrangedSubview:MHHStack(@[quantityLabel, stepper], 8)];
    [card addArrangedSubview:MHButton(@"Update licences", MHButtonStyleSecondary, ^{
        NSString *message = [NSString stringWithFormat:@"Change the subscription to %ld licence(s)? Your next invoice changes; extra licences may be charged now.", (long)quantity];
        [weakSelf billing:@"Update licences?" message:message action:@"Update" method:@"subscriptions.updateLicenceQuantity" params:@{@"qty": @(quantity)} call:^(MeetHourClient *c, NSDictionary *p, MHResultBlock d) { [c.subscriptions updateLicenceQuantity:p completion:d]; } done:@"Licence quantity updated."];
    })];

    __block NSInteger months = 1;
    [card addArrangedSubview:MHLabeled(@"Pause for", MHMenuButton(@[@"1 month", @"2 months", @"3 months"], 0, ^(NSInteger index) { months = index + 1; }))];
    [card addArrangedSubview:MHButton(@"Pause", MHButtonStyleSecondary, ^{
        NSString *message = [NSString stringWithFormat:@"Pause billing for %ld month(s)? Meetings with paid features stop until you resume.", (long)months];
        [weakSelf billing:@"Pause the subscription?" message:message action:@"Pause" method:@"subscriptions.pauseSubscription" params:@{@"months": @(months)} call:^(MeetHourClient *c, NSDictionary *p, MHResultBlock d) { [c.subscriptions pauseSubscription:p completion:d]; } done:@"Subscription paused."];
    })];
    [card addArrangedSubview:MHButton(@"Resume", MHButtonStyleSecondary, ^{
        [weakSelf billing:@"Resume the subscription?" message:@"Billing starts again today." action:@"Resume" method:@"subscriptions.resumeSubscription" params:@{} call:^(MeetHourClient *c, NSDictionary *p, MHResultBlock d) { [c.subscriptions resumeSubscription:p completion:d]; } done:@"Subscription resumed."];
    })];
    [card addArrangedSubview:MHButton(@"Cancel scheduled change", MHButtonStyleSecondary, ^{
        [weakSelf billing:@"Cancel the scheduled change?" message:@"Your current plan continues as it is." action:@"Cancel change" method:@"subscriptions.cancelScheduledChange" params:@{} call:^(MeetHourClient *c, NSDictionary *p, MHResultBlock d) { [c.subscriptions cancelScheduledChange:p completion:d]; } done:@"Scheduled change cancelled."];
    })];
    if (subscriptions.count > 1) {
        NSMutableArray *names = [NSMutableArray array];
        for (NSDictionary *sub in subscriptions) {
            [names addObject:[NSString stringWithFormat:@"%@ (%@)", MHText(MHFirst(sub, @[@"plan_name", @"name"]), @"Plan"), MHText(sub[@"status"], @"—")]];
        }
        __block NSInteger chosen = 0;
        [card addArrangedSubview:MHLabeled(@"Switch to", MHMenuButton(names, 0, ^(NSInteger index) { chosen = index; }))];
        [card addArrangedSubview:MHButton(@"Switch subscription", MHButtonStyleSecondary, ^{
            id subscriptionId = MHFirst(subscriptions[chosen], @[@"subscription_id", @"id"]) ?: @0;
            [weakSelf billing:@"Switch the active subscription?" message:@"Pages then show the other subscription's data." action:@"Switch"
                       method:@"subscriptions.switchSubscription" params:@{@"subscription_id": subscriptionId} call:^(MeetHourClient *c, NSDictionary *p, MHResultBlock d) { [c.subscriptions switchSubscription:p completion:d]; } done:@"Switched subscription."];
        })];
    }
    [card addArrangedSubview:MHButton(@"Cancel subscription", MHButtonStyleDanger, ^{
        [weakSelf billing:@"Cancel the subscription?" message:@"It ends at the end of the current term. You keep access until then." action:@"Cancel subscription"
                   method:@"subscriptions.cancelSubscription" params:@{@"cancel_type": @"end_of_term"} call:^(MeetHourClient *c, NSDictionary *p, MHResultBlock d) { [c.subscriptions cancelSubscription:p completion:d]; } done:@"Subscription cancelled."];
    })];
}

/// Asks, then runs one billing call.
- (void)billing:(NSString *)title message:(NSString *)message action:(NSString *)action method:(NSString *)method params:(NSDictionary *)params
           call:(void (^)(MeetHourClient *client, NSDictionary *params, MHResultBlock done))call done:(NSString *)done {
    MHWeakSelf;
    [self confirm:title message:message action:action destructive:YES then:^{
        [weakSelf run:method params:params call:^(MeetHourClient *c, MHResultBlock finish) {
            call(c, params, finish);
        } then:^(NSDictionary *result) {
            [weakSelf toast:done];
            [weakSelf refresh];
        }];
    }];
}

@end

#pragma mark - Notifications

@implementation MHNotificationsViewController

- (instancetype)init {
    return [super initWithTitle:@"Notifications" subtitle:@"What Meet Hour has told you." icon:@"bell"
                        methods:@[@"notifications.notificationCentre", @"notifications.markNotificationsRead", @"notifications.saveNotificationSettings"]];
}

- (void)refresh {
    [self clearContent];
    UIStackView *inbox = MHCard(@[MHEmpty(@"Loading…")]);
    [self addContent:inbox];
    [self addContent:[self settingsCard]];
    MHWeakSelf;
    NSDictionary *params = @{@"limit": @50, @"page": @1};
    [self run:@"notifications.notificationCentre" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.notifications notificationCentre:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf renderInbox:inbox rows:MHList(result, @[@"notifications"])];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf renderInbox:inbox rows:@[]];
    }];
}

- (BOOL)isUnread:(NSDictionary *)notification {
    id readAt = notification[@"read_at"];
    if (notification[@"is_read"] || notification[@"read"]) return !MHBool(MHFirst(notification, @[@"is_read", @"read"]));
    return !readAt || readAt == NSNull.null;
}

- (void)renderInbox:(UIStackView *)card rows:(NSArray<NSDictionary *> *)rows {
    for (UIView *view in [card.arrangedSubviews copy]) [view removeFromSuperview];
    MHWeakSelf;
    NSUInteger unread = 0;
    for (NSDictionary *row in rows) if ([self isUnread:row]) unread++;
    NSMutableArray *header = [NSMutableArray arrayWithObject:MHTitle(@"Inbox")];
    if (unread) [header addObject:MHBadge([NSString stringWithFormat:@"%lu unread", (unsigned long)unread], MHToneWarning)];
    [header addObject:[[UIView alloc] init]];
    if (unread) [header addObject:MHSmallButton(@"Mark all read", MHButtonStyleSecondary, ^{ [weakSelf markRead:@[]]; })];
    [card addArrangedSubview:MHHStack(header, 8)];
    if (rows.count == 0) [card addArrangedSubview:MHEmpty(@"Nothing new. Meet Hour tells you here about meetings, recordings and billing.")];
    for (NSDictionary *row in rows) {
        BOOL isUnread = [self isUnread:row];
        NSMutableArray *title = [NSMutableArray arrayWithObject:MHLabel(MHText(MHFirst(row, @[@"title", @"subject", @"type"]), @"Notification"), 15, UIFontWeightSemibold, MHTheme.text)];
        if (isUnread) [title addObject:MHBadge(@"Unread", MHToneWarning)];
        [title addObject:[[UIView alloc] init]];
        NSMutableArray *footer = [NSMutableArray arrayWithObjects:MHHint(MHFormatWhen(MHFirst(row, @[@"created_at", @"date"]))), [[UIView alloc] init], nil];
        id notificationId = row[@"id"];
        if (isUnread && notificationId) [footer addObject:MHSmallButton(@"Mark read", MHButtonStyleLink, ^{ [weakSelf markRead:@[notificationId]]; })];
        [card addArrangedSubview:MHDivider()];
        [card addArrangedSubview:MHVStack(@[MHHStack(title, 8), MHLabel(MHText(MHFirst(row, @[@"message", @"body", @"description"]), @""), 14, UIFontWeightRegular, MHTheme.muted),
                                            MHHStack(footer, 8)], 4)];
    }
}

/// Marks the given notifications read, or all of them when the list is empty.
- (void)markRead:(NSArray *)ids {
    MHWeakSelf;
    NSDictionary *params = @{@"ids": ids, @"all": @(ids.count ? 0 : 1)};
    [self run:@"notifications.markNotificationsRead" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.notifications markNotificationsRead:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf toast:@"Marked as read."];
        [weakSelf refresh];
    }];
}

- (UIView *)settingsCard {
    MHWeakSelf;
    NSMutableDictionary *settings = [@{@"email_notification": @1, @"push_notification": @1, @"sms_notification": @0, @"participant_notify_email": @1} mutableCopy];
    NSMutableArray *views = [NSMutableArray arrayWithObject:MHTitle(@"Settings")];
    for (NSArray *row in @[@[@"email_notification", @"E-mail notifications"], @[@"push_notification", @"Push notifications"],
                           @[@"sms_notification", @"SMS notifications"], @[@"participant_notify_email", @"E-mail me when participants join"]]) {
        NSString *key = row[0];
        [views addObject:MHSwitchRow(row[1], [settings[key] boolValue], ^(BOOL on) { settings[key] = @(on ? 1 : 0); }, NULL)];
    }
    [views addObject:MHButton(@"Save settings", MHButtonStylePrimary, ^{
        NSDictionary *params = [settings copy];
        [weakSelf run:@"notifications.saveNotificationSettings" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.notifications saveNotificationSettings:params completion:done];
        } then:^(NSDictionary *result) { [weakSelf toast:@"Notification settings saved."]; }];
    })];
    return MHCard(views);
}

@end
