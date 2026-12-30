//
//  MHDeveloperViewControllers.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Webhooks (the backend's receiver URL and the events it got) and the API Explorer (any endpoint by name).

#import "MHPages.h"

@implementation MHWebhooksViewController

- (instancetype)init {
    self = [super initWithTitle:@"Webhooks" subtitle:@"Events Meet Hour sends to this example." icon:@"arrow.triangle.branch"
                        methods:@[@"GET {backend}/webhooks/events"]];
    self.needsConnection = NO;
    return self;
}

/// The receiver is the backend's /webhooks/meethour (the backend URL without a trailing /api).
- (NSString *)receiverURL {
    NSString *base = MHSession.shared.backendURL;
    while ([base hasSuffix:@"/"]) base = [base substringToIndex:base.length - 1];
    if ([base hasSuffix:@"/api"]) base = [base substringToIndex:base.length - 4];
    return [base stringByAppendingString:@"/webhooks/meethour"];
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    NSString *url = [self receiverURL];
    UILabel *urlLabel = MHLabel(url, 14, UIFontWeightMedium, MHTheme.text);
    urlLabel.font = [UIFont monospacedSystemFontOfSize:13 weight:UIFontWeightMedium];
    [self addContent:MHCard(@[MHTitle(@"Receiver"),
        MHHint(@"A phone can't receive webhooks, so your backend does. Paste its URL in the Meet Hour portal under Developers > Webhook Setup. The backend checks the X-Signature header with the SDK's verifySignature (HMAC-SHA256 of the raw body with your signing secret) and keeps the last 50 events."),
        urlLabel,
        MHHStack(@[MHSmallButton(@"Copy", MHButtonStyleSecondary, ^{ [weakSelf copyText:url]; }),
                   MHSmallButton(@"Refresh", MHButtonStyleSecondary, ^{ [weakSelf refresh]; }), [[UIView alloc] init]], 8)])];
    UIStackView *events = MHCard(@[MHEmpty(@"Loading…")]);
    [self addContent:events];

    MHApiCall *record = [[MHApiCall alloc] init];
    record.method = @"GET {backend}/webhooks/events";
    record.request = @{};
    [MHSession.shared backendGet:@"webhooks/events" completion:^(NSDictionary *json, NSString *error) {
        record.response = json;
        record.error = error;
        [MHSession.shared record:record];
        for (UIView *view in [events.arrangedSubviews copy]) [view removeFromSuperview];
        if (error) {
            [weakSelf showMessage:error tone:MHToneDanger];
            [events addArrangedSubview:MHEmpty(@"No events.")];
            return;
        }
        NSArray *list = MHList(json, @[@"events"]);
        [events addArrangedSubview:MHHStack(@[MHTitle([NSString stringWithFormat:@"Last %lu events", (unsigned long)list.count]), [[UIView alloc] init], MHHint(@"Newest first")], 8)];
        if (list.count == 0) [events addArrangedSubview:MHEmpty(@"No events yet. Join or leave a meeting, or save a recording, to get one.")];
        for (NSDictionary *event in list) {
            NSString *signature = MHText(event[@"signature"], @"");
            MHTone tone = MHBool(event[@"verified"]) ? MHToneSuccess : [signature isEqualToString:@"invalid"] ? MHToneDanger : MHToneMuted;
            UIStackView *texts = MHVStack(@[MHLabel(MHText(event[@"type"], @"unknown"), 15, UIFontWeightSemibold, MHTheme.text),
                                            MHHint([NSString stringWithFormat:@"%@ · %@", MHText(event[@"id"], @""), MHFormatWhen(event[@"receivedAt"])]),
                                            MHHStack(@[MHBadge(signature.length ? signature : @"—", tone), [[UIView alloc] init]], 0)], 3);
            [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
            id payload = event[@"payload"];
            [events addArrangedSubview:MHDivider()];
            [events addArrangedSubview:MHHStack(@[texts, MHSmallButton(@"Payload", MHButtonStyleSecondary, ^{
                [[[MHSheetViewController alloc] initWithTitle:MHText(event[@"type"], @"Event") saveTitle:nil views:@[MHCodeBlock(MHPrettyJSON(payload))] onSave:nil] presentFrom:weakSelf];
            })], 8)];
        }
    }];
}

@end

#pragma mark - API Explorer

@interface MHExplorerViewController ()
@property (nonatomic, copy) NSString *endpoint;
@property (nonatomic, strong) UITextView *bodyView;
@property (nonatomic, strong) UIStackView *responseCard;
@end

@implementation MHExplorerViewController

- (instancetype)init {
    self = [super initWithTitle:@"API Explorer" subtitle:@"Call any endpoint and see the raw request and response." icon:@"terminal"
                        methods:@[@"callEndpoint:params:completion: (any endpoint by name)"]];
    _endpoint = @"upcomingMeetings";
    return self;
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    NSDictionary<NSString *, NSArray<NSString *> *> *modules = MeetHourClient.endpointNamesByModule;
    NSString *module = @"";
    for (NSString *name in modules) if ([modules[name] containsObject:self.endpoint]) module = name;

    NSDictionary *info = [MeetHourClient endpointInfo:self.endpoint] ?: @{};
    NSArray *required = info[@"required"] ?: @[];
    NSArray *optional = info[@"optional"] ?: @[];
    NSMutableDictionary *sample = [NSMutableDictionary dictionary];
    for (NSString *field in required) sample[field] = @"";
    self.bodyView = MHTextArea(MHPrettyJSON(sample), 180);
    self.bodyView.font = [UIFont monospacedSystemFontOfSize:13 weight:UIFontWeightRegular];

    UIButton *picker = MHButton([NSString stringWithFormat:@"%@.%@", module, self.endpoint], MHButtonStyleSecondary, ^{ [weakSelf pickEndpoint]; });
    picker.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    NSString *route = [NSString stringWithFormat:@"%@ /%@", info[@"http"] ?: @"POST", info[@"path"] ?: @""];
    NSString *optionalText = optional.count ? [@"Optional: " stringByAppendingString:[optional componentsJoinedByString:@", "]] : @"No optional fields.";
    NSMutableArray *rows = [NSMutableArray arrayWithObjects:MHLabeled(@"Endpoint", picker), MHHint(route), MHHint(optionalText), nil];
    if (info[@"pending"]) [rows addObject:MHHint([NSString stringWithFormat:@"Needs %@ on the server.", info[@"pending"]])];
    [rows addObjectsFromArray:@[MHLabeled(@"JSON body", self.bodyView),
                                MHButton(@"Send", MHButtonStylePrimary, ^{ [weakSelf send]; })]];
    [self addContent:MHCard(rows)];
    self.responseCard = MHCard(@[]);
    self.responseCard.hidden = YES;
    [self addContent:self.responseCard];
}

- (void)pickEndpoint {
    NSDictionary<NSString *, NSArray<NSString *> *> *modules = MeetHourClient.endpointNamesByModule;
    NSMutableArray *items = [NSMutableArray array];
    NSMutableArray *names = [NSMutableArray array];
    for (NSString *module in [modules.allKeys sortedArrayUsingSelector:@selector(compare:)]) {
        for (NSString *name in modules[module]) {
            [items addObject:[NSString stringWithFormat:@"%@.%@", module, name]];
            [names addObject:name];
        }
    }
    NSUInteger current = [names indexOfObject:self.endpoint];
    MHWeakSelf;
    MHChoiceViewController *choice = [[MHChoiceViewController alloc] initWithTitle:@"Endpoint" items:items
                                                                          selected:current == NSNotFound ? [NSIndexSet indexSet] : [NSIndexSet indexSetWithIndex:current]
                                                                          multiple:NO completion:^(NSIndexSet *selected) {
        if (selected.count == 0) return;
        weakSelf.endpoint = names[selected.firstIndex];
        [weakSelf refresh];
    }];
    [choice presentFrom:self];
}

- (void)send {
    [self.view endEditing:YES];
    [self clearAlerts];
    if ([self.endpoint isEqualToString:@"login"] || [self.endpoint isEqualToString:@"refreshToken"]) {
        [self showMessage:[NSString stringWithFormat:@"%@ runs on your backend (POST {backend}/token): the app never holds the client secret.", self.endpoint] tone:MHToneInfo];
        return;
    }
    NSString *text = [self.bodyView.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    NSError *parseError = nil;
    id body = text.length ? [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:&parseError] : @{};
    if (![body isKindOfClass:NSDictionary.class]) {
        [self showMessage:[NSString stringWithFormat:@"The body is not a JSON object%@", parseError ? [@": " stringByAppendingString:parseError.localizedDescription] : @"."] tone:MHToneDanger];
        return;
    }
    MHWeakSelf;
    NSString *endpoint = self.endpoint;
    NSString *method = [NSString stringWithFormat:@"callEndpoint %@", endpoint];
    self.sdkMethods = @[method];
    [self run:method params:body call:^(MeetHourClient *c, MHResultBlock done) {
        if ([[MeetHourClient endpointInfo:endpoint][@"returnsText"] boolValue]) {
            [c callTextEndpoint:endpoint params:body completion:^(NSString *csv, NSError *error) { done(csv ? @{@"text": csv} : nil, error); }];
        } else {
            [c callEndpoint:endpoint params:body completion:done];
        }
    } then:^(NSDictionary *result) {
        [weakSelf showResponse:result status:@"200" ok:YES];
    } failed:^(NSError *error) {
        NSInteger status = [MeetHourErrors statusOf:error];
        id content = error.userInfo[MeetHourErrors.bodyKey] ?: @{@"message": [MeetHourErrors messageOf:error]};
        [weakSelf showResponse:content status:status ? [NSString stringWithFormat:@"%ld", (long)status] : @"error" ok:NO];
    }];
}

- (void)showResponse:(id)content status:(NSString *)status ok:(BOOL)ok {
    for (UIView *view in [self.responseCard.arrangedSubviews copy]) [view removeFromSuperview];
    [self.responseCard addArrangedSubview:MHHStack(@[MHTitle(@"Response"), MHBadge(status, ok ? MHToneSuccess : MHToneDanger), [[UIView alloc] init]], 8)];
    [self.responseCard addArrangedSubview:MHCodeBlock(MHPrettyJSON(content))];
    self.responseCard.hidden = NO;
}

@end
