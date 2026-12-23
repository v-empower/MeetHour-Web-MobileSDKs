//
//  MHWebinarDetailsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  One webinar: Overview (details, role links), Registration (form, banner, media), Registrants (list, add, import,
//  export), Payments and People (participants with roles). Same tabs as the Flutter example's webinar_details.dart.

#import "MHPages.h"
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

static NSArray<NSString *> *MHWebinarRoles(void) {
    return @[@"moderator", @"panelist", @"presenter", @"participant", @"visitor"];
}

/// A MIME type for an upload from its file name.
static NSString *MHMimeType(NSString *filename) {
    UTType *type = [UTType typeWithFilenameExtension:filename.pathExtension];
    return type.preferredMIMEType ?: @"application/octet-stream";
}

@interface MHWebinarDetailsViewController () <UIDocumentPickerDelegate>
@property (nonatomic, copy) NSString *room;
@property (nonatomic) NSInteger tab;
@property (nonatomic, strong) UIStackView *body;
@property (nonatomic, strong) NSMutableDictionary<NSString *, NSDictionary *> *tokens;
@property (nonatomic, copy, nullable) void (^picked)(NSURL *url);
// Registration form state.
@property (nonatomic, strong) NSMutableDictionary *registration;
@property (nonatomic, strong, nullable) MeetHourUpload *banner;
@property (nonatomic, strong) UITextView *highlightsView;
@property (nonatomic, strong) NSMutableArray<NSString *> *mediaURLs;
// Registrants selected for bulk delete.
@property (nonatomic, strong) NSMutableSet *selectedRegistrants;
@end

/// "19.99" as an exact decimal, so JSON carries 19.99 and not 19.989999….
static NSDecimalNumber *MHDecimal(NSString *text) {
    NSDecimalNumber *value = [NSDecimalNumber decimalNumberWithString:text ?: @"" locale:[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"]];
    return [value isEqualToNumber:NSDecimalNumber.notANumber] ? NSDecimalNumber.zero : value;
}

@implementation MHWebinarDetailsViewController

- (instancetype)initWithRoom:(NSString *)room title:(NSString *)title {
    self = [super initWithTitle:title.length ? title : room subtitle:@"Webinars with registration, panelists and an audience." icon:@"person.3.sequence"
                        methods:@[@"webinars.viewWebinar", @"webinars.deleteWebinar", @"webinars.webinarToken", @"webinars.viewRegistration",
                                  @"webinars.updateRegistration", @"webinars.uploadRegistrationMedia", @"webinars.listRegistrants", @"webinars.createRegistrant",
                                  @"webinars.viewRegistrant", @"webinars.resendRegistrantEmail", @"webinars.deleteRegistrants", @"webinars.importRegistrants",
                                  @"webinars.exportRegistrants", @"webinars.listWebinarPayments", @"webinars.listParticipants", @"webinars.addParticipant",
                                  @"webinars.updateParticipant", @"webinars.removeParticipant", @"contacts.listGroups"]];
    _room = [room copy];
    _tokens = [NSMutableDictionary dictionary];
    _mediaURLs = [NSMutableArray array];
    _selectedRegistrants = [NSMutableSet set];
    return self;
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    [self addContent:MHPillTabs(@[@"Overview", @"Registration", @"Registrants", @"Payments", @"People"], self.tab, ^(NSInteger index) {
        weakSelf.tab = index;
        [weakSelf loadTab];
    })];
    self.body = MHVStack(@[], 16);
    [self addContent:self.body];
    [self loadTab];
}

- (void)setBodyViews:(NSArray<UIView *> *)views {
    for (UIView *view in [self.body.arrangedSubviews copy]) [view removeFromSuperview];
    for (UIView *view in views) [self.body addArrangedSubview:view];
}

- (void)loadTab {
    [self clearAlerts];
    [self setBodyViews:@[MHCard(@[MHEmpty(@"Loading…")])]];
    switch (self.tab) {
        case 0: [self loadOverview]; break;
        case 1: [self loadRegistration]; break;
        case 2: [self loadRegistrants]; break;
        case 3: [self loadPayments]; break;
        default: [self loadPeople]; break;
    }
}

- (NSDictionary *)roomParams {
    return @{@"room": self.room};
}

#pragma mark - Overview

- (void)loadOverview {
    MHWeakSelf;
    NSDictionary *params = [self roomParams];
    [self run:@"webinars.viewWebinar" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars viewWebinar:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf renderOverview:result];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf renderOverview:@{}];
    }];
}

- (void)renderOverview:(NSDictionary *)webinar {
    MHWeakSelf;
    NSDictionary *schedule = [webinar[@"schedule"] isKindOfClass:NSDictionary.class] ? webinar[@"schedule"] : webinar;
    UIStackView *details = MHCard(@[MHTitle(@"Details"), MHKeyValue(@"Room", self.room),
        MHKeyValue(@"Starts", MHFormatWhen(schedule[@"startAt"])), MHKeyValue(@"Ends", MHFormatWhen(schedule[@"endAt"])),
        MHKeyValue(@"Time zone", MHText(schedule[@"timezone"], @"")),
        MHButton(@"Remove webinar", MHButtonStyleDanger, ^{
            NSString *message = [NSString stringWithFormat:@"Turns %@ back into a normal meeting. The meeting itself stays.", weakSelf.room];
            [weakSelf confirm:@"Remove webinar?" message:message action:@"Remove" destructive:YES then:^{
                NSDictionary *params = [weakSelf roomParams];
                [weakSelf run:@"webinars.deleteWebinar" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                    [c.webinars deleteWebinar:params completion:done];
                } then:^(NSDictionary *r) { [weakSelf.navigationController popViewControllerAnimated:YES]; }];
            }];
        })]);
    NSMutableArray *links = [NSMutableArray arrayWithObjects:MHTitle(@"Role links"), MHHint(@"Each link carries a join token for one role. Treat it like a password."), nil];
    for (NSString *role in MHWebinarRoles()) {
        NSDictionary *token = self.tokens[role];
        UILabel *name = MHLabel(role.capitalizedString, 15, UIFontWeightSemibold, MHTheme.text);
        [name.widthAnchor constraintEqualToConstant:100].active = YES;
        NSMutableArray *row = [NSMutableArray arrayWithObject:name];
        if (!token) {
            [row addObject:MHSmallButton(@"Get link", MHButtonStyleSecondary, ^{ [weakSelf fetchToken:role]; })];
        } else {
            NSString *link = MHText(MHFirst(token, @[@"joinURL", @"joinUrl"]), @"");
            [row addObject:MHSmallButton(@"Copy link", MHButtonStyleSecondary, ^{ [weakSelf copyText:link]; })];
            [row addObject:MHSmallButton(@"Join", MHButtonStylePrimary, ^{ [weakSelf joinAs:role]; })];
        }
        [row addObject:[[UIView alloc] init]];
        [links addObject:MHHStack(row, 8)];
    }
    [self setBodyViews:@[details, MHCard(links)]];
}

- (void)fetchToken:(NSString *)role {
    MHWeakSelf;
    NSDictionary *params = @{@"room": self.room, @"role": role, @"name": [role isEqualToString:@"visitor"] ? @"Audience" : [@"Example " stringByAppendingString:role]};
    [self run:@"webinars.webinarToken" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars webinarToken:params completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.tokens[role] = result;
        [weakSelf loadOverview];
    }];
}

/// Joins with the role's token; the pcode is in the link's query.
- (void)joinAs:(NSString *)role {
    NSDictionary *token = self.tokens[role];
    NSURLComponents *link = [NSURLComponents componentsWithString:MHText(MHFirst(token, @[@"joinURL", @"joinUrl"]), @"")];
    NSString *pcode = nil;
    for (NSURLQueryItem *item in link.queryItems) {
        if ([item.name isEqualToString:@"pcode"]) pcode = item.value;
    }
    [MHSession.shared requestJoin:[MHJoinRequest requestWithMeetingId:self.room jwt:MHText(token[@"jwt"], @"") pcode:pcode
                                                                label:[@"Webinar · " stringByAppendingString:role]]];
}

#pragma mark - Registration

- (void)loadRegistration {
    MHWeakSelf;
    NSDictionary *params = [self roomParams];
    [self run:@"webinars.viewRegistration" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars viewRegistration:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf fillRegistration:MHObject(result, @[@"registration"])];
        [weakSelf renderRegistration];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf setBodyViews:@[]];
    }];
}

/// The form's state from a RegistrationDetail. The API sends the price in minor units; the form uses major units.
- (void)fillRegistration:(NSDictionary *)reg {
    NSMutableDictionary *state = [NSMutableDictionary dictionary];
    state[@"mode"] = MHText(reg[@"mode"], @"none");
    state[@"open"] = @(reg[@"open"] == nil || reg[@"open"] == NSNull.null || MHBool(reg[@"open"]));
    state[@"external_url"] = MHText(reg[@"external_url"], @"");
    state[@"capacity"] = MHText(reg[@"capacity"], @"");
    state[@"closes_at"] = MHText(reg[@"closes_at"], @"");
    NSMutableDictionary *fields = [@{@"phone": @"off", @"org": @"off", @"job_title": @"off", @"country": @"off"} mutableCopy];
    NSDictionary *given = MHDictionary(reg[@"fields"]);
    for (NSString *key in fields.allKeys) if (given[key]) fields[key] = MHText(given[key], @"off");
    state[@"fields"] = fields;
    state[@"questions"] = [MHList(@{@"q": reg[@"questions"] ?: @[]}, @[@"q"]) mutableCopy];
    state[@"highlights"] = [reg[@"highlights"] isKindOfClass:NSArray.class] ? [reg[@"highlights"] componentsJoinedByString:@"\n"] : @"";
    state[@"show_speakers"] = @(reg[@"show_speakers"] == nil || MHBool(reg[@"show_speakers"]));
    state[@"show_host"] = @(reg[@"show_host"] == nil || MHBool(reg[@"show_host"]));
    state[@"show_seats_left"] = @(MHBool(reg[@"show_seats_left"]));
    NSDictionary *price = [reg[@"price"] isKindOfClass:NSDictionary.class] ? reg[@"price"] : nil;
    state[@"free"] = @(price == nil);
    state[@"amount"] = price ? [NSString stringWithFormat:@"%.2f", [MHText(price[@"amount"], @"0") doubleValue] / 100.0] : @"";
    state[@"currency"] = MHText(price[@"currency"], @"usd");
    NSMutableSet *reminders = [NSMutableSet set];
    if ([reg[@"reminders"] isKindOfClass:NSArray.class]) for (id r in reg[@"reminders"]) [reminders addObject:@(MHInt(r, 0))];
    state[@"reminders"] = reminders;
    state[@"banner_url"] = MHText(reg[@"banner_url"], @"");
    state[@"remove_banner"] = @NO;
    self.registration = state;
    self.banner = nil;
    self.highlightsView = nil;
}

- (void)renderRegistration {
    MHWeakSelf;
    NSMutableDictionary *state = self.registration;
    NSArray *modes = @[@"none", @"page", @"external"];
    UIButton *mode = MHMenuButton(@[@"None", @"Meet Hour registration page", @"External link"], MAX(0, (NSInteger)[modes indexOfObject:state[@"mode"]]), ^(NSInteger index) {
        state[@"mode"] = modes[index];
    });
    UITextField * (^bound)(NSString *, NSString *, UIKeyboardType) = ^UITextField *(NSString *key, NSString *placeholder, UIKeyboardType keyboard) {
        UITextField *field = MHField(placeholder, state[key]);
        field.keyboardType = keyboard;
        [field addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) { state[key] = ((UITextField *)a.sender).text ?: @""; }] forControlEvents:UIControlEventEditingChanged];
        return field;
    };
    UIView * (^toggle)(NSString *, NSString *) = ^UIView *(NSString *key, NSString *title) {
        return MHSwitchRow(title, [state[key] boolValue], ^(BOOL on) { state[key] = @(on); }, NULL);
    };

    NSMutableArray *how = [NSMutableArray arrayWithObjects:MHTitle(@"How people sign up"), MHLabeled(@"Mode", mode), toggle(@"open", @"Registration open"),
        MHLabeled(@"External URL", bound(@"external_url", @"https://…", UIKeyboardTypeURL)),
        MHLabeled(@"Capacity", bound(@"capacity", @"No limit", UIKeyboardTypeNumberPad)),
        MHLabeled(@"Closes at (yyyy-MM-dd HH:mm)", bound(@"closes_at", @"Never", UIKeyboardTypeDefault)), nil];

    NSMutableArray *fieldsCard = [NSMutableArray arrayWithObject:MHTitle(@"Fields")];
    NSArray *levels = @[@"off", @"optional", @"required"];
    for (NSArray *field in @[@[@"phone", @"Phone"], @[@"org", @"Organisation"], @[@"job_title", @"Job title"], @[@"country", @"Country"]]) {
        NSString *key = field[0];
        UIButton *menu = MHMenuButton(@[@"Off", @"Optional", @"Required"], MAX(0, (NSInteger)[levels indexOfObject:state[@"fields"][key]]), ^(NSInteger index) {
            state[@"fields"][key] = levels[index];
        });
        [fieldsCard addObject:MHLabeled(field[1], menu)];
    }
    [fieldsCard addObject:MHTitle(@"Questions")];
    NSMutableArray *questions = state[@"questions"];
    if (questions.count == 0) [fieldsCard addObject:MHHint(@"No custom questions.")];
    [questions enumerateObjectsUsingBlock:^(NSDictionary *q, NSUInteger index, BOOL *stop) {
        NSString *text = [NSString stringWithFormat:@"%@ (%@%@)", MHText(q[@"label"], @"Question"), MHText(q[@"type"], @"text"), MHBool(q[@"required"]) ? @", required" : @""];
        UILabel *label = MHLabel(text, 14, UIFontWeightRegular, MHTheme.text);
        [label setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
        [fieldsCard addObject:MHHStack(@[label, MHSmallButton(@"Remove", MHButtonStyleDanger, ^{
            [questions removeObjectAtIndex:index];
            [weakSelf renderRegistration];
        })], 8)];
    }];
    [fieldsCard addObject:MHButton(@"Add a question", MHButtonStyleSecondary, ^{ [weakSelf addQuestion]; })];

    if (self.highlightsView) state[@"highlights"] = self.highlightsView.text ?: @"";
    self.highlightsView = MHTextArea(state[@"highlights"], 90);
    NSArray *page = @[MHTitle(@"Landing page"), MHLabeled(@"Highlights (one per line)", self.highlightsView),
                      toggle(@"show_speakers", @"Show speakers"), toggle(@"show_host", @"Show host"), toggle(@"show_seats_left", @"Show seats left")];

    NSMutableArray *price = [NSMutableArray arrayWithObjects:MHTitle(@"Price and reminders"), toggle(@"free", @"Free"),
        MHLabeled(@"Amount (e.g. 19.99)", bound(@"amount", @"0.00", UIKeyboardTypeDecimalPad)),
        MHLabeled(@"Currency", bound(@"currency", @"usd", UIKeyboardTypeDefault)), MHHint(@"Reminders"), nil];
    NSMutableSet *reminders = state[@"reminders"];
    for (NSArray *reminder in @[@[@1440, @"1 day before"], @[@60, @"1 hour before"], @[@15, @"15 minutes before"]]) {
        NSNumber *offset = reminder[0];
        [price addObject:MHSwitchRow(reminder[1], [reminders containsObject:offset], ^(BOOL on) {
            if (on) [reminders addObject:offset]; else [reminders removeObject:offset];
        }, NULL)];
    }

    NSString *bannerText = self.banner ? [NSString stringWithFormat:@"New banner: %@", self.banner.filename]
                                       : [state[@"banner_url"] length] ? state[@"banner_url"] : @"No banner.";
    NSMutableArray *media = [NSMutableArray arrayWithObjects:MHTitle(@"Banner and media"), MHHint(bannerText),
        MHButton(@"Choose a banner image", MHButtonStyleSecondary, ^{
            [weakSelf pickFile:@[UTTypeImage] then:^(NSURL *url) {
                NSData *data = [NSData dataWithContentsOfURL:url];
                if (!data) return;
                weakSelf.banner = [[MeetHourUpload alloc] initWithData:data filename:url.lastPathComponent contentType:MHMimeType(url.lastPathComponent)];
                state[@"remove_banner"] = @NO;
                [weakSelf renderRegistration];
            }];
        }),
        toggle(@"remove_banner", @"Remove the banner"),
        MHButton(@"Upload a photo or video for the page", MHButtonStyleSecondary, ^{ [weakSelf uploadMedia]; }), nil];
    for (NSString *url in self.mediaURLs) [media addObject:MHHStack(@[MHHint(url), MHSmallButton(@"Copy", MHButtonStyleLink, ^{ [weakSelf copyText:url]; })], 6)];

    [self setBodyViews:@[MHCard(how), MHCard(fieldsCard), MHCard(page), MHCard(price), MHCard(media),
                         MHButton(@"Save registration", MHButtonStylePrimary, ^{ [weakSelf saveRegistration]; })]];
}

- (void)addQuestion {
    MHWeakSelf;
    UITextField *label = MHField(@"Question", nil);
    label.autocapitalizationType = UITextAutocapitalizationTypeSentences;
    NSArray *types = @[@"text", @"textarea", @"number", @"select", @"checkbox"];
    __block NSString *type = @"text";
    __block BOOL required = NO;
    UITextField *options = MHField(@"Options for select, comma-separated", nil);
    NSArray *views = @[MHLabeled(@"Question", label), MHLabeled(@"Answer type", MHMenuButton(types, 0, ^(NSInteger index) { type = types[index]; })),
                       MHLabeled(@"Options", options), MHSwitchRow(@"Required", NO, ^(BOOL on) { required = on; }, NULL)];
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:@"Add a question" saveTitle:@"Add" views:views onSave:^(MHSheetViewController *s) {
        if (label.text.length == 0) return;
        NSMutableDictionary *question = [@{@"label": label.text, @"type": type, @"required": @(required)} mutableCopy];
        if ([type isEqualToString:@"select"]) {
            NSMutableArray *list = [NSMutableArray array];
            for (NSString *option in [options.text ?: @"" componentsSeparatedByString:@","]) {
                NSString *trimmed = [option stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
                if (trimmed.length) [list addObject:trimmed];
            }
            question[@"options"] = list;
        }
        [weakSelf.registration[@"questions"] addObject:question];
        [s close];
        [weakSelf renderRegistration];
    }];
    [sheet presentFrom:self];
}

- (void)saveRegistration {
    [self.view endEditing:YES];
    NSMutableDictionary *state = self.registration;
    state[@"highlights"] = self.highlightsView.text ?: @"";
    NSMutableArray *highlights = [NSMutableArray array];
    for (NSString *line in [state[@"highlights"] componentsSeparatedByCharactersInSet:NSCharacterSet.newlineCharacterSet]) {
        NSString *trimmed = [line stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
        if (trimmed.length) [highlights addObject:trimmed];
    }
    NSMutableDictionary *params = [@{
        @"room": self.room,
        @"mode": state[@"mode"],
        @"open": state[@"open"],
        @"fields": state[@"fields"],
        @"questions": state[@"questions"],
        @"highlights": highlights,
        @"show_speakers": state[@"show_speakers"],
        @"show_host": state[@"show_host"],
        @"show_seats_left": state[@"show_seats_left"],
        // Price in major units (e.g. 19.99); null makes the webinar free.
        @"price": [state[@"free"] boolValue] ? NSNull.null : @{@"amount": MHDecimal(state[@"amount"]), @"currency": state[@"currency"]},
        @"reminders": [[state[@"reminders"] allObjects] sortedArrayUsingSelector:@selector(compare:)],
    } mutableCopy];
    if ([state[@"mode"] isEqualToString:@"external"]) params[@"external_url"] = state[@"external_url"];
    if (MHInt(state[@"capacity"], 0) > 0) params[@"capacity"] = @(MHInt(state[@"capacity"], 0));
    if ([state[@"closes_at"] length]) params[@"closes_at"] = state[@"closes_at"];
    if ([state[@"remove_banner"] boolValue]) params[@"remove_banner"] = @YES;
    // A chosen file makes the SDK send the request as multipart/form-data.
    if (self.banner) params[@"banner"] = self.banner;
    MHWeakSelf;
    [self run:@"webinars.updateRegistration" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars updateRegistration:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf fillRegistration:MHObject(result, @[@"registration"])];
        [weakSelf renderRegistration];
        [weakSelf toast:MHText(result[@"message"], @"Registration saved.")];
    }];
}

- (void)uploadMedia {
    MHWeakSelf;
    [self pickFile:@[UTTypeImage, UTTypeMovie] then:^(NSURL *url) {
        NSData *data = [NSData dataWithContentsOfURL:url];
        if (!data) return;
        UTType *type = [UTType typeWithFilenameExtension:url.pathExtension];
        NSDictionary *params = @{@"room": weakSelf.room, @"kind": [type conformsToType:UTTypeMovie] ? @"video" : @"photo",
                                 @"file": [[MeetHourUpload alloc] initWithData:data filename:url.lastPathComponent contentType:MHMimeType(url.lastPathComponent)]};
        [weakSelf run:@"webinars.uploadRegistrationMedia" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars uploadRegistrationMedia:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf.mediaURLs addObject:MHText(result[@"url"], @"")];
            [weakSelf renderRegistration];
        }];
    }];
}

- (void)pickFile:(NSArray<UTType *> *)types then:(void (^)(NSURL *url))then {
    self.picked = then;
    UIDocumentPickerViewController *picker = [[UIDocumentPickerViewController alloc] initForOpeningContentTypes:types asCopy:YES];
    picker.delegate = self;
    [self presentViewController:picker animated:YES completion:nil];
}

- (void)documentPicker:(UIDocumentPickerViewController *)controller didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
    if (urls.firstObject && self.picked) self.picked(urls.firstObject);
    self.picked = nil;
}

#pragma mark - Registrants

- (void)loadRegistrants {
    MHWeakSelf;
    NSDictionary *params = [self roomParams];
    [self run:@"webinars.listRegistrants" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars listRegistrants:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf renderRegistrants:MHList(result, @[@"registrants"])];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf renderRegistrants:@[]];
    }];
}

- (void)renderRegistrants:(NSArray<NSDictionary *> *)rows {
    MHWeakSelf;
    [self.selectedRegistrants removeAllObjects];
    UIStackView *actions = MHHStack(@[MHSmallButton(@"Add registrant", MHButtonStylePrimary, ^{ [weakSelf addRegistrant]; }),
                                      MHSmallButton(@"Import", MHButtonStyleSecondary, ^{ [weakSelf importRegistrants]; }),
                                      MHSmallButton(@"Export CSV", MHButtonStyleSecondary, ^{ [weakSelf exportRegistrants]; }), [[UIView alloc] init]], 8);
    NSMutableArray *list = [NSMutableArray arrayWithObjects:MHTitle([NSString stringWithFormat:@"Registrants (%lu)", (unsigned long)rows.count]), actions, nil];
    if (rows.count == 0) [list addObject:MHEmpty(@"No one has registered yet.")];
    for (NSDictionary *row in rows) {
        id registrantId = row[@"id"] ?: @0;
        UIStackView *texts = MHVStack(@[MHLabel(MHPersonName(row), 15, UIFontWeightSemibold, MHTheme.text),
                                        MHHint([NSString stringWithFormat:@"%@ · %@", MHText(row[@"email"], @""), MHFormatWhen(row[@"registered_at"])])], 2);
        UIView *select = MHSwitchRow(@"Select", NO, ^(BOOL on) {
            if (on) [weakSelf.selectedRegistrants addObject:registrantId]; else [weakSelf.selectedRegistrants removeObject:registrantId];
        }, NULL);
        [list addObject:MHDivider()];
        [list addObject:texts];
        [list addObject:MHHStack(@[MHSmallButton(@"View", MHButtonStyleSecondary, ^{ [weakSelf viewRegistrant:registrantId]; }),
                                   MHSmallButton(@"Resend", MHButtonStyleSecondary, ^{ [weakSelf resend:registrantId]; }),
                                   MHSmallButton(@"Delete", MHButtonStyleDanger, ^{ [weakSelf deleteRegistrants:@[registrantId]]; }),
                                   [[UIView alloc] init], select], 6)];
    }
    if (rows.count) {
        [list addObject:MHButton(@"Delete selected", MHButtonStyleDanger, ^{
            if (weakSelf.selectedRegistrants.count) [weakSelf deleteRegistrants:weakSelf.selectedRegistrants.allObjects];
        })];
    }
    [self setBodyViews:@[MHCard(list)]];
}

- (void)viewRegistrant:(id)registrantId {
    MHWeakSelf;
    NSDictionary *params = @{@"room": self.room, @"registrant_id": registrantId};
    [self run:@"webinars.viewRegistrant" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars viewRegistrant:params completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *registrant = MHObject(result, @[@"registrant"]);
        NSString *link = MHText(registrant[@"join_url"], @"");
        NSArray *views = @[MHKeyValue(@"Name", MHPersonName(registrant)), MHKeyValue(@"E-mail", MHText(registrant[@"email"], @"")),
                           MHKeyValue(@"Status", MHText(registrant[@"status"], @"")), MHKeyValue(@"Source", MHText(registrant[@"source"], @"")),
                           MHKeyValue(@"Join link", link),
                           MHButton(@"Copy join link", MHButtonStyleSecondary, ^{ UIPasteboard.generalPasteboard.string = link; })];
        [[[MHSheetViewController alloc] initWithTitle:@"Registrant" saveTitle:nil views:views onSave:nil] presentFrom:weakSelf];
    }];
}

- (void)resend:(id)registrantId {
    MHWeakSelf;
    NSDictionary *params = @{@"room": self.room, @"registrant_id": registrantId};
    [self run:@"webinars.resendRegistrantEmail" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars resendRegistrantEmail:params completion:done];
    } then:^(NSDictionary *result) { [weakSelf toast:@"Join link sent again."]; }];
}

- (void)deleteRegistrants:(NSArray *)ids {
    MHWeakSelf;
    NSString *message = [NSString stringWithFormat:@"Removes %lu registrant(s); their join links stop working.", (unsigned long)ids.count];
    [self confirm:@"Delete registrants?" message:message action:@"Delete" destructive:YES then:^{
        NSDictionary *params = ids.count == 1 ? @{@"room": weakSelf.room, @"registrant_id": ids.firstObject} : @{@"room": weakSelf.room, @"registrant_ids": ids};
        [weakSelf run:@"webinars.deleteRegistrants" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars deleteRegistrants:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Deleted."];
            [weakSelf loadRegistrants];
        }];
    }];
}

- (void)addRegistrant {
    MHWeakSelf;
    UITextField *first = MHField(@"First name", nil);
    UITextField *last = MHField(@"Last name", nil);
    UITextField *email = MHField(@"E-mail", nil);
    email.keyboardType = UIKeyboardTypeEmailAddress;
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:@"Add registrant" saveTitle:@"Add"
        views:@[MHLabeled(@"First name", first), MHLabeled(@"Last name", last), MHLabeled(@"E-mail", email)] onSave:^(MHSheetViewController *s) {
        NSDictionary *params = @{@"room": weakSelf.room, @"first_name": first.text ?: @"", @"last_name": last.text ?: @"", @"email": email.text ?: @""};
        [s close];
        [weakSelf run:@"webinars.createRegistrant" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars createRegistrant:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Registered. Meet Hour e-mails them their join link."];
            [weakSelf loadRegistrants];
        }];
    }];
    [sheet presentFrom:self];
}

/// Paste "first,last,email" lines and/or pick a contact group; shows added / already / skipped / errors.
- (void)importRegistrants {
    MHWeakSelf;
    [self run:@"contacts.listGroups" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.contacts listGroups:@{} completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf showImportWithGroups:MHList(result, @[@"groups", @"contact_groups"])];
    } failed:^(NSError *error) {
        // Pasting still works without groups.
        [weakSelf showImportWithGroups:@[]];
    }];
}

- (void)showImportWithGroups:(NSArray<NSDictionary *> *)groups {
    MHWeakSelf;
    UITextView *people = MHTextArea(@"", 120);
    people.font = [UIFont monospacedSystemFontOfSize:13 weight:UIFontWeightRegular];
    NSMutableArray *names = [NSMutableArray arrayWithObject:@"None"];
    for (NSDictionary *group in groups) [names addObject:MHText(group[@"name"], @"Group")];
    __block NSInteger chosen = 0;
    NSArray *views = @[MHLabeled(@"One person per line: first name, last name, e-mail", people), MHHint(@"Priya,Shah,priya@example.com"),
                       MHLabeled(@"Or a contact group", MHMenuButton(names, 0, ^(NSInteger index) { chosen = index; }))];
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:@"Import registrants" saveTitle:@"Import" views:views onSave:^(MHSheetViewController *s) {
        NSMutableArray *rows = [NSMutableArray array];
        for (NSString *line in [people.text componentsSeparatedByCharactersInSet:NSCharacterSet.newlineCharacterSet]) {
            NSArray *cells = [line componentsSeparatedByString:@","];
            if (cells.count < 3) continue;
            NSString *(^cell)(NSUInteger) = ^NSString *(NSUInteger i) { return [cells[i] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet]; };
            [rows addObject:@{@"first_name": cell(0), @"last_name": cell(1), @"email": cell(2)}];
        }
        NSMutableDictionary *params = [@{@"room": weakSelf.room} mutableCopy];
        if (rows.count) params[@"registrants"] = rows;
        if (chosen > 0) params[@"contact_group_id"] = groups[chosen - 1][@"id"] ?: @0;
        if (params.count == 1) return;
        [s close];
        [weakSelf run:@"webinars.importRegistrants" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars importRegistrants:params completion:done];
        } then:^(NSDictionary *result) {
            NSArray *errors = MHList(result, @[@"errors"]);
            NSMutableArray *summary = [NSMutableArray arrayWithObjects:MHKeyValue(@"Added", MHText(result[@"added"], @"0")),
                MHKeyValue(@"Already registered", MHText(result[@"already"], @"0")), MHKeyValue(@"Skipped", MHText(result[@"skipped"], @"0")),
                MHKeyValue(@"Errors", [NSString stringWithFormat:@"%lu", (unsigned long)errors.count]), nil];
            for (NSDictionary *e in [errors subarrayWithRange:NSMakeRange(0, MIN(5, errors.count))]) {
                [summary addObject:MHAlertView(MHToneDanger, [NSString stringWithFormat:@"%@: %@", MHText(e[@"email"], @""), MHText(e[@"message"], @"")])];
            }
            [[[MHSheetViewController alloc] initWithTitle:@"Import finished" saveTitle:nil views:summary onSave:nil] presentFrom:weakSelf];
            [weakSelf loadRegistrants];
        }];
    }];
    [sheet presentFrom:self];
}

/// exportRegistrants returns the CSV as text; it's saved to a file and shared.
- (void)exportRegistrants {
    MHWeakSelf;
    NSDictionary *params = [self roomParams];
    __block NSString *csv = nil;
    [self run:@"webinars.exportRegistrants" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars exportRegistrants:params completion:^(NSString *text, NSError *error) {
            csv = text;
            done(text ? @{@"csv": text} : nil, error);
        }];
    } then:^(NSDictionary *result) {
        NSURL *file = [NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[NSString stringWithFormat:@"registrants-%@.csv", weakSelf.room]];
        [csv writeToURL:file atomically:YES encoding:NSUTF8StringEncoding error:nil];
        UIActivityViewController *share = [[UIActivityViewController alloc] initWithActivityItems:@[file] applicationActivities:nil];
        share.popoverPresentationController.sourceView = weakSelf.view;
        [weakSelf presentViewController:share animated:YES completion:nil];
    }];
}

#pragma mark - Payments

- (void)loadPayments {
    MHWeakSelf;
    NSDictionary *params = [self roomParams];
    [self run:@"webinars.listWebinarPayments" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars listWebinarPayments:params completion:done];
    } then:^(NSDictionary *result) {
        NSArray *payments = MHList(result, @[@"payments"]);
        NSMutableArray *rows = [NSMutableArray arrayWithObject:MHTitle(@"Payments")];
        if (payments.count == 0) [rows addObject:MHEmpty(@"No payments. Free webinars have none; set a price on the Registration tab.")];
        for (NSDictionary *payment in payments) {
            NSString *status = MHText(payment[@"status"], @"");
            MHTone tone = [status isEqualToString:@"paid"] || [status isEqualToString:@"succeeded"] ? MHToneSuccess : [status containsString:@"refund"] ? MHToneWarning : MHToneMuted;
            UIStackView *texts = MHVStack(@[MHLabel(MHText(payment[@"name"], MHText(payment[@"email"], @"—")), 15, UIFontWeightSemibold, MHTheme.text),
                                            MHHint([NSString stringWithFormat:@"%@ · %@ · %@", MHText(payment[@"email"], @""), MHText(payment[@"gateway"], @""), MHFormatWhen(payment[@"paid_at"])])], 2);
            [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
            [rows addObject:MHDivider()];
            [rows addObject:MHHStack(@[texts, MHVStack(@[MHLabel(MHFormatMinor(payment[@"amount"], payment[@"currency"]), 15, UIFontWeightBold, MHTheme.text), MHBadge(status.length ? status : @"—", tone)], 4)], 8)];
        }
        [weakSelf setBodyViews:@[MHCard(rows)]];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf setBodyViews:@[]];
    }];
}

#pragma mark - People

- (void)loadPeople {
    MHWeakSelf;
    NSDictionary *params = [self roomParams];
    [self run:@"webinars.listParticipants" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.webinars listParticipants:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf renderPeople:MHList(result, @[@"participants"])];
    } failed:^(NSError *error) {
        if ([MeetHourErrors isNotFound:error]) {
            [weakSelf showMessage:@"This Meet Hour server doesn't offer webinar people management yet (the API answered 404)." tone:MHToneInfo];
            [weakSelf setBodyViews:@[]];
        } else {
            [weakSelf showError:error];
            [weakSelf renderPeople:@[]];
        }
    }];
}

- (void)renderPeople:(NSArray<NSDictionary *> *)people {
    MHWeakSelf;
    NSMutableArray *rows = [NSMutableArray arrayWithObject:MHTitle(@"People")];
    if (people.count == 0) [rows addObject:MHEmpty(@"No one has a role yet.")];
    for (NSDictionary *person in people) {
        NSString *link = MHText(MHFirst(person, @[@"joinUrl", @"join_url"]), @"");
        NSString *destination = MHText(MHFirst(person, @[@"initialDestination", @"initial_destination"]), @"main");
        UIStackView *texts = MHVStack(@[MHLabel(MHText(person[@"name"], @"—"), 15, UIFontWeightSemibold, MHTheme.text), MHHint(MHText(person[@"email"], @"No e-mail")),
                                        MHHStack(@[MHBadge(MHText(person[@"role"], @""), MHToneViolet), MHBadge(destination, MHToneInfo), [[UIView alloc] init]], 6)], 3);
        [rows addObject:MHDivider()];
        [rows addObject:texts];
        [rows addObject:MHHStack(@[MHSmallButton(@"Change", MHButtonStyleSecondary, ^{ [weakSelf changeParticipant:person]; }),
                                   MHSmallButton(@"Copy link", MHButtonStyleSecondary, ^{ [weakSelf copyText:link]; }),
                                   MHSmallButton(@"Remove", MHButtonStyleDanger, ^{ [weakSelf removeParticipant:person]; }), [[UIView alloc] init]], 6)];
    }

    UITextField *name = MHField(@"Name", nil);
    name.autocapitalizationType = UITextAutocapitalizationTypeWords;
    UITextField *email = MHField(@"E-mail (optional)", nil);
    email.keyboardType = UIKeyboardTypeEmailAddress;
    NSArray *roles = @[@"panelist", @"presenter", @"moderator", @"participant", @"visitor"];
    NSArray *destinations = @[@"main", @"backstage"];
    __block NSInteger role = 0, destination = 0;
    __block BOOL notify = YES;
    UIStackView *add = MHCard(@[MHTitle(@"Add a person"), MHLabeled(@"Name", name), MHLabeled(@"E-mail", email),
        MHLabeled(@"Role", MHMenuButton(roles, 0, ^(NSInteger index) { role = index; })),
        MHLabeled(@"Starts in", MHMenuButton(@[@"Main room", @"Backstage"], 0, ^(NSInteger index) { destination = index; })),
        MHSwitchRow(@"E-mail them their link", YES, ^(BOOL on) { notify = on; }, NULL),
        MHButton(@"Add", MHButtonStylePrimary, ^{
            if (name.text.length == 0) return;
            NSMutableDictionary *params = [@{@"room": weakSelf.room, @"name": name.text, @"role": roles[role],
                                             @"initial_destination": destinations[destination], @"notify": @(notify)} mutableCopy];
            if (email.text.length) params[@"email"] = email.text;
            [weakSelf run:@"webinars.addParticipant" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                [c.webinars addParticipant:params completion:done];
            } then:^(NSDictionary *result) {
                [weakSelf toast:MHText(result[@"message"], @"Added.")];
                [weakSelf renderPeople:MHList(result, @[@"participants"])];
            }];
        })]);
    [self setBodyViews:@[MHCard(rows), add]];
}

- (void)changeParticipant:(NSDictionary *)person {
    MHWeakSelf;
    UIAlertController *sheet = [UIAlertController alertControllerWithTitle:MHText(person[@"name"], @"Person") message:@"Change role or where they start."
                                                            preferredStyle:UIAlertControllerStyleActionSheet];
    void (^update)(NSDictionary *) = ^(NSDictionary *change) {
        NSMutableDictionary *params = [@{@"room": weakSelf.room, @"participant_id": person[@"id"] ?: @""} mutableCopy];
        [params addEntriesFromDictionary:change];
        [weakSelf run:@"webinars.updateParticipant" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars updateParticipant:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:MHText(result[@"message"], @"Updated.")];
            [weakSelf renderPeople:MHList(result, @[@"participants"])];
        }];
    };
    for (NSString *role in MHWebinarRoles()) {
        [sheet addAction:[UIAlertAction actionWithTitle:[@"Role: " stringByAppendingString:role] style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            update(@{@"role": role});
        }]];
    }
    for (NSString *destination in @[@"main", @"backstage"]) {
        [sheet addAction:[UIAlertAction actionWithTitle:[@"Starts in: " stringByAppendingString:destination] style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            update(@{@"initial_destination": destination});
        }]];
    }
    [sheet addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
    sheet.popoverPresentationController.sourceView = self.view;
    [self presentViewController:sheet animated:YES completion:nil];
}

- (void)removeParticipant:(NSDictionary *)person {
    MHWeakSelf;
    [self confirm:[NSString stringWithFormat:@"Remove %@?", MHText(person[@"name"], @"this person")] message:@"Their link stops working and they're told by e-mail."
           action:@"Remove" destructive:YES then:^{
        NSDictionary *params = @{@"room": weakSelf.room, @"participant_id": person[@"id"] ?: @""};
        [weakSelf run:@"webinars.removeParticipant" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.webinars removeParticipant:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:MHText(result[@"message"], @"Removed.")];
            [weakSelf renderPeople:MHList(result, @[@"participants"])];
        }];
    }];
}

@end
