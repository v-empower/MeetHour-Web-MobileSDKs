//
//  ViewController.m
//  MeetHourSDKTest
//
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

#import "ViewController.h"
#import "ConferenceViewController.h"

static UIColor *MHColor(NSInteger red, NSInteger green, NSInteger blue) {
    return [UIColor colorWithRed:red / 255.0 green:green / 255.0 blue:blue / 255.0 alpha:1.0];
}

@interface ViewController ()
@property (nonatomic, strong) UITextField *roomInput;
@property (nonatomic, strong) UITextField *serverInput;
@property (nonatomic, strong) UITextField *subjectInput;
@property (nonatomic, strong) UITextField *displayNameInput;
@property (nonatomic, strong) UITextField *emailInput;
@property (nonatomic, strong) UITextField *meetingNameInput;
@property (nonatomic, strong) UITextField *passcodeInput;
@property (nonatomic, strong) UITextField *dateInput;
@property (nonatomic, strong) UITextField *timeInput;
@property (nonatomic, strong) UITextField *clientIdInput;
@property (nonatomic, strong) UITextField *clientSecretInput;
@property (nonatomic, strong) UITextField *usernameInput;
@property (nonatomic, strong) UITextField *passwordInput;
@property (nonatomic, copy) NSString *accessToken;
@property (nonatomic, strong) UIDatePicker *datePicker;
@property (nonatomic, strong) UIDatePicker *timePicker;
@property (nonatomic, strong) UISwitch *audioInput;
@property (nonatomic, strong) UISwitch *videoInput;
@property (nonatomic, strong) UIStackView *pageStack;
@property (nonatomic, strong) NSMutableArray<UIButton *> *tabButtons;
@property (nonatomic, copy) NSArray<NSDictionary *> *joinOptions;
@property (nonatomic, copy) NSString *loadedMeetingId;
@property (nonatomic, copy) NSString *meetingPcode;
@property (nonatomic, copy) NSString *joinToken;
@property (nonatomic, assign) NSInteger selectedTab;
@property (nonatomic, assign) NSInteger selectedJoinOptionIndex;
@property (nonatomic, assign) BOOL isLoadingMeeting;
@property (nonatomic, assign) BOOL isJoiningMeeting;
@property (nonatomic, strong) UIView *loadingOverlay;
@property (nonatomic, strong) UIActivityIndicatorView *loadingIndicator;
@property (nonatomic, strong) UILabel *loadingLabel;
@property (nonatomic, assign) NSUInteger pendingRequestCount;
@end

@implementation ViewController

- (void)viewDidLoad {
    [super viewDidLoad];
    self.isAudio = YES;
    self.isVideoOn = YES;
    self.room = nil;
    self.tabButtons = [NSMutableArray array];
    self.joinOptions = @[];
    self.loadedMeetingId = @"";
    self.meetingPcode = @"";
    self.view.backgroundColor = MHColor(241, 245, 249);
    for (UIView *subview in [self.view.subviews copy]) {
        [subview removeFromSuperview];
    }
    [self buildAppShell];

    UITapGestureRecognizer *gestureRecognizer =
        [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(dismissKeyboard)];
    [self.view addGestureRecognizer:gestureRecognizer];
    gestureRecognizer.cancelsTouchesInView = NO;
}

- (void)viewWillAppear:(BOOL)animated {
    [super viewWillAppear:animated];
    if (self.selectedTab == 2) {
        self.isJoiningMeeting = NO;
        [self renderPage];
    }
}

- (void)dismissKeyboard {
    [self.view endEditing:YES];
}

- (IBAction)aMethodAudio:(UISwitch *)sender {
    self.isAudio = sender.isOn;
}

- (IBAction)aMethodVideo:(UISwitch *)sender {
    self.isVideoOn = sender.isOn;
}

- (BOOL)shouldPerformSegueWithIdentifier:(NSString *)identifier sender:(id)sender {
    if ([identifier isEqualToString:@"joinConference"]) {
        self.room = [self.roomInput.text stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        if (self.room.length == 0) {
            [self showMessage:@"Meeting ID required"
                      message:@"Enter a meeting ID or room name to continue."];
            return NO;
        }
    }
    return YES;
}

- (void)prepareForSegue:(UIStoryboardSegue *)segue sender:(id)sender {
    if ([[segue identifier] isEqualToString:@"joinConference"]) {
        [self.view endEditing:YES];
        ConferenceViewController *vc = [segue destinationViewController];
        vc.room = self.room;
        vc.pcode = self.meetingPcode ?: @"";
        vc.jwtToken = self.joinToken;
        vc.serverUrl = self.serverInput.text.length > 0 ? self.serverInput.text : @"https://meethour.io";
        vc.subject = self.subjectInput.text;
        vc.displayName = self.displayNameInput.text;
        vc.email = self.emailInput.text;
        vc.isVideoOn = self.videoInput.isOn;
        vc.isAudioMuted = self.audioInput.isOn;
    }
}

- (BOOL)textFieldShouldReturn:(UITextField *)textField {
    [textField resignFirstResponder];
    return YES;
}

- (void)buildAppShell {
    UIStackView *root = [[UIStackView alloc] init];
    root.axis = UILayoutConstraintAxisVertical;
    root.spacing = 0;
    root.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:root];
    UILayoutGuide *safe = self.view.safeAreaLayoutGuide;
    [NSLayoutConstraint activateConstraints:@[
        [root.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor],
        [root.trailingAnchor constraintEqualToAnchor:safe.trailingAnchor],
        [root.topAnchor constraintEqualToAnchor:safe.topAnchor],
        [root.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor]
    ]];

    UIView *header = [[UIView alloc] init];
    header.backgroundColor = UIColor.whiteColor;
    UILabel *brand = [self label:@"MeetHour" size:20 color:MHColor(15, 23, 42) weight:UIFontWeightBold];
    UILabel *subtitle = [self label:@"Native SDK example" size:13 color:MHColor(100, 116, 139) weight:UIFontWeightRegular];
    UIStackView *headerRow = [[UIStackView alloc] initWithArrangedSubviews:@[brand, [UIView new], subtitle]];
    headerRow.alignment = UIStackViewAlignmentCenter;
    headerRow.translatesAutoresizingMaskIntoConstraints = NO;
    [header addSubview:headerRow];
    [NSLayoutConstraint activateConstraints:@[
        [headerRow.leadingAnchor constraintEqualToAnchor:header.leadingAnchor constant:16],
        [headerRow.trailingAnchor constraintEqualToAnchor:header.trailingAnchor constant:-16],
        [headerRow.topAnchor constraintEqualToAnchor:header.topAnchor constant:12],
        [headerRow.bottomAnchor constraintEqualToAnchor:header.bottomAnchor constant:-12]
    ]];
    [root addArrangedSubview:header];

    UIScrollView *scroll = [[UIScrollView alloc] init];
    scroll.alwaysBounceVertical = YES;
    [root addArrangedSubview:scroll];
    self.pageStack = [[UIStackView alloc] init];
    self.pageStack.axis = UILayoutConstraintAxisVertical;
    self.pageStack.spacing = 12;
    self.pageStack.layoutMarginsRelativeArrangement = YES;
    self.pageStack.layoutMargins = UIEdgeInsetsMake(18, 16, 24, 16);
    self.pageStack.translatesAutoresizingMaskIntoConstraints = NO;
    [scroll addSubview:self.pageStack];
    [NSLayoutConstraint activateConstraints:@[
        [self.pageStack.leadingAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.leadingAnchor],
        [self.pageStack.trailingAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.trailingAnchor],
        [self.pageStack.topAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.topAnchor],
        [self.pageStack.bottomAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.bottomAnchor],
        [self.pageStack.widthAnchor constraintEqualToAnchor:scroll.frameLayoutGuide.widthAnchor]
    ]];

    UIStackView *tabs = [[UIStackView alloc] init];
    tabs.axis = UILayoutConstraintAxisHorizontal;
    tabs.distribution = UIStackViewDistributionFillEqually;
    tabs.spacing = 8;
    tabs.layoutMarginsRelativeArrangement = YES;
    tabs.layoutMargins = UIEdgeInsetsMake(8, 10, 8, 10);
    tabs.backgroundColor = UIColor.whiteColor;
    NSArray<NSString *> *titles = @[@"Home", @"Schedule", @"Join"];
    [titles enumerateObjectsUsingBlock:^(NSString *title, NSUInteger index, BOOL *stop) {
        UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
        button.tag = index;
        [button setTitle:title forState:UIControlStateNormal];
        button.titleLabel.font = [UIFont systemFontOfSize:15 weight:UIFontWeightSemibold];
        button.layer.cornerRadius = 12;
        [button addTarget:self action:@selector(selectTab:) forControlEvents:UIControlEventTouchUpInside];
        [tabs addArrangedSubview:button];
        [self.tabButtons addObject:button];
    }];
    [root addArrangedSubview:tabs];
    [self updateTabs];
    [self renderPage];
}

- (void)selectTab:(UIButton *)sender {
    self.selectedTab = sender.tag;
    [self updateTabs];
    [self renderPage];
}

- (void)updateTabs {
    [self.tabButtons enumerateObjectsUsingBlock:^(UIButton *button, NSUInteger index, BOOL *stop) {
        [button setTitleColor:index == self.selectedTab ? MHColor(37, 99, 235) : MHColor(100, 116, 139)
                     forState:UIControlStateNormal];
        button.backgroundColor = index == self.selectedTab ? MHColor(219, 234, 254) : UIColor.whiteColor;
    }];
}

- (void)renderPage {
    for (UIView *view in [self.pageStack.arrangedSubviews copy]) {
        [self.pageStack removeArrangedSubview:view];
        [view removeFromSuperview];
    }
    NSArray<NSString *> *titles = @[@"Welcome", @"Schedule", @"Join"];
    NSArray<NSString *> *intros = @[
        @"Connect your developer account, schedule a meeting, or join an existing one.",
        @"Create a meeting using the MeetHour Schedule Meeting API.",
        @"Enter a meeting ID to join with the MeetHour SDK."
    ];
    [self.pageStack addArrangedSubview:[self label:titles[self.selectedTab] size:24 color:MHColor(15, 23, 42) weight:UIFontWeightBold]];
    UILabel *intro = [self label:intros[self.selectedTab] size:15 color:MHColor(100, 116, 139) weight:UIFontWeightRegular];
    intro.numberOfLines = 0;
    [self.pageStack addArrangedSubview:intro];
    [self.pageStack addArrangedSubview:self.selectedTab == 0 ? [self homeCard] : (self.selectedTab == 1 ? [self scheduleCard] : [self joinCard])];
}

- (UIView *)newCardWithStack:(UIStackView **)stackOutput {
    UIView *card = [[UIView alloc] init];
    card.backgroundColor = UIColor.whiteColor;
    card.layer.cornerRadius = 14;
    card.layer.borderWidth = 0.5;
    card.layer.borderColor = MHColor(226, 232, 240).CGColor;
    UIStackView *stack = [[UIStackView alloc] init];
    stack.axis = UILayoutConstraintAxisVertical;
    stack.spacing = 12;
    stack.translatesAutoresizingMaskIntoConstraints = NO;
    [card addSubview:stack];
    [NSLayoutConstraint activateConstraints:@[
        [stack.leadingAnchor constraintEqualToAnchor:card.leadingAnchor constant:16],
        [stack.trailingAnchor constraintEqualToAnchor:card.trailingAnchor constant:-16],
        [stack.topAnchor constraintEqualToAnchor:card.topAnchor constant:16],
        [stack.bottomAnchor constraintEqualToAnchor:card.bottomAnchor constant:-16]
    ]];
    *stackOutput = stack;
    return card;
}

- (UIView *)homeCard {
    UIStackView *stack;
    UIView *card = [self newCardWithStack:&stack];
    [stack addArrangedSubview:[self label:@"Connect your developer account" size:18 color:MHColor(15, 23, 42) weight:UIFontWeightBold]];
    [stack addArrangedSubview:[self notice:@"Demo only: enter your developer credentials to request an API token. Never ship client secrets or account passwords in a production mobile app; use your backend."]];
    if (!self.clientIdInput) self.clientIdInput = [self input:@"Client ID from Developers"];
    [stack addArrangedSubview:self.clientIdInput];
    if (!self.clientSecretInput) self.clientSecretInput = [self input:@"Client secret"];
    self.clientSecretInput.secureTextEntry = YES;
    [stack addArrangedSubview:self.clientSecretInput];
    if (!self.usernameInput) self.usernameInput = [self input:@"MeetHour account email"];
    self.usernameInput.keyboardType = UIKeyboardTypeEmailAddress;
    [stack addArrangedSubview:self.usernameInput];
    if (!self.passwordInput) self.passwordInput = [self input:@"MeetHour account password"];
    self.passwordInput.secureTextEntry = YES;
    [stack addArrangedSubview:self.passwordInput];
    [stack addArrangedSubview:[self label:self.accessToken.length ? @"Access token received" : @"No access token yet"
                                      size:14 color:self.accessToken.length ? UIColor.systemGreenColor : MHColor(100, 116, 139)
                                     weight:UIFontWeightSemibold]];
    [stack addArrangedSubview:[self actionButton:self.accessToken.length ? @"Get a new access token" : @"Get access token"
                                          action:@selector(getAccessToken)]];
    [stack addArrangedSubview:[self actionButton:@"Schedule a meeting" action:@selector(openSchedule)]];
    return card;
}

- (UIView *)scheduleCard {
    UIStackView *stack;
    UIView *card = [self newCardWithStack:&stack];
    [stack addArrangedSubview:[self label:@"Schedule a meeting" size:18 color:MHColor(15, 23, 42) weight:UIFontWeightBold]];
    [stack addArrangedSubview:[self label:@"Meeting details" size:14 color:MHColor(100, 116, 139) weight:UIFontWeightRegular]];
    self.meetingNameInput = [self input:@"e.g. Weekly team call"];
    self.passcodeInput = [self input:@"Passcode"];
    self.dateInput = [self input:@"Date"];
    self.timeInput = [self input:@"Time"];
    [stack addArrangedSubview:self.meetingNameInput];
    [stack addArrangedSubview:self.passcodeInput];
    [stack addArrangedSubview:self.dateInput];
    [stack addArrangedSubview:self.timeInput];
    [stack addArrangedSubview:[self notice:self.accessToken.length
        ? @"This sends a request to the MeetHour Schedule Meeting API."
        : @"Get an access token on the Home tab before scheduling."]];
    if (!self.datePicker) {
        self.datePicker = [[UIDatePicker alloc] init];
        self.datePicker.datePickerMode = UIDatePickerModeDate;
        self.datePicker.preferredDatePickerStyle = UIDatePickerStyleWheels;
        [self.datePicker addTarget:self action:@selector(dateChanged) forControlEvents:UIControlEventValueChanged];
    }
    if (!self.timePicker) {
        self.timePicker = [[UIDatePicker alloc] init];
        self.timePicker.datePickerMode = UIDatePickerModeTime;
        self.timePicker.preferredDatePickerStyle = UIDatePickerStyleWheels;
        [self.timePicker addTarget:self action:@selector(timeChanged) forControlEvents:UIControlEventValueChanged];
    }
    self.dateInput.inputView = self.datePicker;
    self.dateInput.text = [self formattedDate:self.datePicker.date format:@"dd-MM-yyyy"];
    self.timeInput.inputView = self.timePicker;
    self.timeInput.text = [self formattedDate:self.timePicker.date format:@"hh:mm a"];
    [stack addArrangedSubview:[self actionButton:@"Create meeting" action:@selector(scheduleMeeting)]];
    return card;
}

- (UIView *)joinCard {
    UIStackView *stack;
    UIView *card = [self newCardWithStack:&stack];
    if (self.joinOptions.count > 0) {
        [stack addArrangedSubview:[self label:@"Choose how to join" size:18 color:MHColor(15, 23, 42) weight:UIFontWeightBold]];
        [stack addArrangedSubview:[self label:[NSString stringWithFormat:@"Meeting ID %@", self.roomInput.text ?: @""]
                                         size:14 color:MHColor(100, 116, 139) weight:UIFontWeightRegular]];
        [self.joinOptions enumerateObjectsUsingBlock:^(NSDictionary *option, NSUInteger index, BOOL *stop) {
            [stack addArrangedSubview:[self joinOptionButton:option index:index]];
        }];
        NSString *role = self.joinOptions[self.selectedJoinOptionIndex][@"role"] ?: @"meeting";
        NSString *title = self.isJoiningMeeting ? @"Preparing to join..." :
            [NSString stringWithFormat:@"Join as %@", role];
        [stack addArrangedSubview:[self actionButton:title action:@selector(joinMeeting)]];
        [stack addArrangedSubview:[self actionButton:@"Join another meeting" action:@selector(resetMeeting)]];
    } else {
        [stack addArrangedSubview:[self label:@"Join a meeting" size:18 color:MHColor(15, 23, 42) weight:UIFontWeightBold]];
        [stack addArrangedSubview:[self label:@"Enter the meeting ID or room name provided by the organizer."
                                         size:14 color:MHColor(100, 116, 139) weight:UIFontWeightRegular]];
        self.roomInput = [self input:@"e.g. MHR123456789"];
        self.roomInput.text = self.loadedMeetingId;
        self.serverInput = [self input:@"Server URL"];
        if (self.serverInput.text.length == 0) self.serverInput.text = @"https://meethour.io";
        self.subjectInput = [self input:@"Subject (optional)"];
        self.displayNameInput = [self input:@"Display name"];
        self.emailInput = [self input:@"Email"];
        [stack addArrangedSubview:self.roomInput];
        [stack addArrangedSubview:self.serverInput];
        [stack addArrangedSubview:self.subjectInput];
        [stack addArrangedSubview:self.displayNameInput];
        [stack addArrangedSubview:self.emailInput];
        self.audioInput = [[UISwitch alloc] init];
        self.audioInput.on = self.isAudio;
        self.videoInput = [[UISwitch alloc] init];
        self.videoInput.on = self.isVideoOn;
        [self.audioInput addTarget:self action:@selector(aMethodAudio:) forControlEvents:UIControlEventValueChanged];
        [self.videoInput addTarget:self action:@selector(aMethodVideo:) forControlEvents:UIControlEventValueChanged];
        [stack addArrangedSubview:[self switchRow:@"Mute audio" control:self.audioInput]];
        [stack addArrangedSubview:[self switchRow:@"Mute video" control:self.videoInput]];
        if (self.accessToken.length == 0) {
            [stack addArrangedSubview:[self notice:@"Get an access token on the Home tab to load meeting details and choose a role."]];
        }
        NSString *loadTitle = self.isLoadingMeeting ? @"Loading meeting..." : @"Load meeting";
        [stack addArrangedSubview:[self actionButton:loadTitle action:@selector(loadMeeting)]];
    }
    return card;
}

- (UIButton *)joinOptionButton:(NSDictionary *)option index:(NSUInteger)index {
    UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
    button.tag = index;
    NSString *title = [NSString stringWithFormat:@"%@\n%@", option[@"name"] ?: @"",
                       option[@"role"] ?: @""];
    [button setTitle:title forState:UIControlStateNormal];
    [button setTitleColor:MHColor(15, 23, 42) forState:UIControlStateNormal];
    button.titleLabel.font = [UIFont systemFontOfSize:15 weight:UIFontWeightMedium];
    button.titleLabel.numberOfLines = 0;
    button.titleLabel.textAlignment = NSTextAlignmentLeft;
    button.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeft;
    BOOL selected = index == self.selectedJoinOptionIndex;
    button.backgroundColor = selected ? MHColor(239, 246, 255) : UIColor.whiteColor;
    button.layer.cornerRadius = 10;
    button.layer.borderWidth = selected ? 1.5 : 1;
    button.layer.borderColor = (selected ? MHColor(37, 99, 235) : MHColor(226, 232, 240)).CGColor;
    [button.heightAnchor constraintGreaterThanOrEqualToConstant:58].active = YES;
    [button addTarget:self action:@selector(selectJoinOption:) forControlEvents:UIControlEventTouchUpInside];
    return button;
}

- (void)openSchedule {
    self.selectedTab = 1;
    [self updateTabs];
    [self renderPage];
}

- (void)joinMeeting {
    [self.view endEditing:YES];
    if (self.isJoiningMeeting) return;
    self.room = [self.roomInput.text stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (self.room.length == 0) {
        [self showMessage:@"Meeting ID required"
                  message:@"Enter a meeting ID or room name to continue."];
        return;
    }
    if (self.joinOptions.count == 0 || self.selectedJoinOptionIndex >= self.joinOptions.count) {
        [self showMessage:@"Load a meeting first"
                  message:@"Enter a meeting ID and load it to choose how to join."];
        return;
    }
    NSDictionary *option = self.joinOptions[self.selectedJoinOptionIndex];
    if (![option[@"requiresToken"] boolValue]) {
        self.joinToken = nil;
        [self performSegueWithIdentifier:@"joinConference" sender:self];
        return;
    }
    if (self.accessToken.length == 0) {
        [self showMessage:@"Access token required"
                  message:@"Get an access token on the Home tab before joining as a moderator or participant."];
        return;
    }

    NSMutableDictionary *body = [@{@"meeting_id": self.roomInput.text ?: @""} mutableCopy];
    id contactId = option[@"contactId"];
    if (contactId && contactId != NSNull.null) body[@"contact_id"] = contactId;
    self.isJoiningMeeting = YES;
    [self renderPage];
    [self postJSON:@"/api/v1.2/getjwt" token:self.accessToken body:body
     loadingMessage:@"Preparing to join..."
        completion:^(NSDictionary *response, NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{
            self.isJoiningMeeting = NO;
            if (error) {
                [self renderPage];
                [self showMessage:@"Could not join" message:error.localizedDescription];
                return;
            }
            NSString *jwt = [response[@"jwt"] isKindOfClass:NSString.class] ? response[@"jwt"] : @"";
            if (jwt.length == 0) {
                [self renderPage];
                [self showMessage:@"Could not join"
                          message:response[@"message"] ?: @"No join token returned."];
                return;
            }
            self.joinToken = jwt;
            [self performSegueWithIdentifier:@"joinConference" sender:self];
        });
    }];
}

- (void)loadMeeting {
    [self.view endEditing:YES];
    if (self.isLoadingMeeting) return;
    if (self.accessToken.length == 0) {
        [self showMessage:@"Access token required"
                  message:@"Get an access token on the Home tab before loading a meeting."];
        return;
    }
    NSString *meetingId = [self.roomInput.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if (meetingId.length == 0) {
        [self showMessage:@"Meeting ID required" message:@"Enter the meeting ID to load its join options."];
        return;
    }

    self.isLoadingMeeting = YES;
    self.loadedMeetingId = meetingId;
    self.joinOptions = @[];
    [self postJSON:@"/api/v1.2/meeting/viewmeeting" token:self.accessToken
              body:@{@"meeting_id": meetingId}
    loadingMessage:@"Loading meeting..."
        completion:^(NSDictionary *response, NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{
            self.isLoadingMeeting = NO;
            if (error) {
                [self showMessage:@"Could not load the meeting" message:error.localizedDescription];
                return;
            }
            NSDictionary *meeting = [response[@"meeting"] isKindOfClass:NSDictionary.class]
                ? response[@"meeting"] : nil;
            if (!meeting) {
                [self showMessage:@"Could not load the meeting"
                          message:response[@"message"] ?: @"Meeting not found."];
                return;
            }

            NSDictionary *organizer = [response[@"organizer"] isKindOfClass:NSDictionary.class]
                ? response[@"organizer"] : @{};
            NSMutableArray<NSDictionary *> *options = [NSMutableArray arrayWithObject:@{
                @"name": [self personName:organizer fallback:@"Organizer"],
                @"role": @"Organizer · Moderator",
                @"requiresToken": @YES
            }];
            NSArray<NSDictionary *> *hosts = [meeting[@"hosts"] isKindOfClass:NSArray.class]
                ? meeting[@"hosts"] : @[];
            NSMutableSet<NSString *> *hostIds = [NSMutableSet set];
            for (NSDictionary *host in hosts) {
                id hostId = host[@"id"];
                if (hostId && hostId != NSNull.null) {
                    [hostIds addObject:[hostId description]];
                }
                NSMutableDictionary *option = [@{
                    @"name": [self personName:host fallback:@"Moderator"],
                    @"role": @"Moderator",
                    @"requiresToken": @YES
                } mutableCopy];
                if (hostId && hostId != NSNull.null) option[@"contactId"] = hostId;
                [options addObject:option];
            }

            NSArray<NSDictionary *> *attendees = [response[@"meeting_attendees"] isKindOfClass:NSArray.class]
                ? response[@"meeting_attendees"]
                : ([meeting[@"meeting_attendees"] isKindOfClass:NSArray.class]
                    ? meeting[@"meeting_attendees"] : @[]);
            for (NSDictionary *attendee in attendees) {
                id contactId = attendee[@"contact_id"];
                if (!contactId || contactId == NSNull.null
                    || [hostIds containsObject:[contactId description]]) {
                    continue;
                }
                [options addObject:@{
                    @"name": [self personName:attendee fallback:@"Participant"],
                    @"role": @"Participant",
                    @"contactId": contactId,
                    @"requiresToken": @YES
                }];
            }
            [options addObject:@{
                @"name": @"Guest",
                @"role": @"Joins without logging in",
                @"requiresToken": @NO
            }];

            self.loadedMeetingId = meetingId;
            self.roomInput.text = meetingId;
            self.meetingPcode = [meeting[@"pcode"] isKindOfClass:NSString.class] ? meeting[@"pcode"] : @"";
            self.joinOptions = options;
            self.selectedJoinOptionIndex = 0;
            [self renderPage];
        });
    }];
}

- (NSString *)personName:(NSDictionary *)person fallback:(NSString *)fallback {
    NSString *first = [person[@"first_name"] isKindOfClass:NSString.class] ? person[@"first_name"] : @"";
    NSString *last = [person[@"last_name"] isKindOfClass:NSString.class] ? person[@"last_name"] : @"";
    NSString *fullName = [[NSString stringWithFormat:@"%@ %@", first, last]
        stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if (fullName.length > 0) return fullName;
    if ([person[@"name"] isKindOfClass:NSString.class]) return person[@"name"];
    if ([person[@"email"] isKindOfClass:NSString.class]) return person[@"email"];
    return fallback;
}

- (void)selectJoinOption:(UIButton *)sender {
    self.selectedJoinOptionIndex = sender.tag;
    [self renderPage];
}

- (void)resetMeeting {
    self.loadedMeetingId = @"";
    self.roomInput.text = @"";
    self.meetingPcode = @"";
    self.joinToken = nil;
    self.joinOptions = @[];
    self.selectedJoinOptionIndex = 0;
    [self renderPage];
}

- (void)getAccessToken {
    [self.view endEditing:YES];
    NSString *clientId = [self.clientIdInput.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    NSString *username = [self.usernameInput.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if (clientId.length == 0 || self.clientSecretInput.text.length == 0
        || username.length == 0 || self.passwordInput.text.length == 0) {
        [self showMessage:@"Credentials required"
                  message:@"Enter your client ID, client secret, account email, and password."];
        return;
    }

    NSDictionary *body = @{
        @"grant_type": @"password",
        @"client_id": clientId,
        @"client_secret": self.clientSecretInput.text,
        @"username": username,
        @"password": self.passwordInput.text
    };
    [self postJSON:@"/oauth/token" token:nil body:body loadingMessage:@"Getting access token..."
        completion:^(NSDictionary *response, NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (error) {
                [self showMessage:@"Could not get the access token" message:error.localizedDescription];
                return;
            }
            NSString *token = [response[@"access_token"] isKindOfClass:NSString.class] ? response[@"access_token"] : @"";
            if (token.length == 0) {
                [self showMessage:@"Could not get the access token"
                          message:response[@"message"] ?: @"No access token returned."];
                return;
            }
            self.accessToken = token;
            [self renderPage];
            [self showMessage:@"Access token received"
                      message:@"The token is held in memory for this app session."];
        });
    }];
}

- (void)dateChanged {
    self.dateInput.text = [self formattedDate:self.datePicker.date format:@"dd-MM-yyyy"];
}

- (void)timeChanged {
    self.timeInput.text = [self formattedDate:self.timePicker.date format:@"hh:mm a"];
}

- (void)scheduleMeeting {
    [self.view endEditing:YES];
    if (self.accessToken.length == 0) {
        [self showMessage:@"Access token required" message:@"Get an access token on the Home tab first."];
        return;
    }
    NSString *meetingName = [self.meetingNameInput.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    NSString *passcode = [self.passcodeInput.text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if (meetingName.length == 0 || passcode.length == 0) {
        [self showMessage:@"Meeting details required" message:@"Enter a meeting name and passcode."];
        return;
    }
    NSDictionary *body = @{
        @"meeting_name": meetingName,
        @"passcode": passcode,
        @"meeting_date": [self formattedDate:self.datePicker.date format:@"dd-MM-yyyy"],
        @"meeting_time": [self formattedDate:self.timePicker.date format:@"hh:mm"],
        @"meeting_meridiem": [self formattedDate:self.timePicker.date format:@"a"],
        @"timezone": NSTimeZone.localTimeZone.name,
        @"options": @[@"ALLOW_GUEST"],
        @"is_show_portal": @1,
        @"send_calendar_invite": @1
    };
    [self postJSON:@"/api/v1.2/meeting/schedulemeeting"
             token:self.accessToken body:body loadingMessage:@"Creating meeting..."
        completion:^(NSDictionary *response, NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (error) {
                [self showMessage:@"Could not schedule the meeting" message:error.localizedDescription];
                return;
            }
            NSDictionary *data = [response[@"data"] isKindOfClass:NSDictionary.class] ? response[@"data"] : nil;
            NSString *meetingId = data[@"meeting_id"] ? [data[@"meeting_id"] description] : @"";
            if (![response[@"success"] boolValue] || meetingId.length == 0) {
                [self showMessage:@"Could not schedule the meeting"
                          message:response[@"message"] ?: @"The API response did not contain a meeting ID."];
                return;
            }
            NSString *passcode = data[@"passcode"] ?: data[@"pcode"] ?: self.passcodeInput.text ?: @"";
            UIAlertController *alert = [UIAlertController alertControllerWithTitle:@"Meeting created"
                message:[NSString stringWithFormat:@"Meeting ID: %@\nPasscode: %@", meetingId, passcode]
                preferredStyle:UIAlertControllerStyleAlert];
            [alert addAction:[UIAlertAction actionWithTitle:@"Join now" style:UIAlertActionStyleDefault
                handler:^(UIAlertAction *action) {
                    self.loadedMeetingId = meetingId;
                    self.joinOptions = @[];
                    self.selectedTab = 2;
                    [self updateTabs];
                    [self renderPage];
                    self.roomInput.text = meetingId;
                    [self loadMeeting];
                }]];
            [alert addAction:[UIAlertAction actionWithTitle:@"Close" style:UIAlertActionStyleCancel handler:nil]];
            [self presentViewController:alert animated:YES completion:nil];
        });
    }];
}

- (NSString *)formattedDate:(NSDate *)date format:(NSString *)format {
    NSDateFormatter *formatter = [[NSDateFormatter alloc] init];
    formatter.locale = [NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
    formatter.timeZone = NSTimeZone.localTimeZone;
    formatter.dateFormat = format;
    return [formatter stringFromDate:date];
}

- (void)postJSON:(NSString *)path
           token:(NSString *)token
            body:(NSDictionary *)body
  loadingMessage:(NSString *)loadingMessage
      completion:(void (^)(NSDictionary *response, NSError *error))completion {
    [self beginLoadingWithMessage:loadingMessage];

    NSURL *url = [NSURL URLWithString:[@"https://api.meethour.io" stringByAppendingString:path]];
    if (!url) {
        [self finishRequestWithResponse:@{} error:[NSError errorWithDomain:@"MeetHourAPI" code:0
            userInfo:@{NSLocalizedDescriptionKey: @"Invalid API URL."}] completion:completion];
        return;
    }
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
    request.HTTPMethod = @"POST";
    [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
    if (token.length > 0) {
        [request setValue:[@"Bearer " stringByAppendingString:token] forHTTPHeaderField:@"Authorization"];
    }
    NSError *serializationError;
    request.HTTPBody = [NSJSONSerialization dataWithJSONObject:body options:0 error:&serializationError];
    if (serializationError) {
        [self finishRequestWithResponse:@{} error:serializationError completion:completion];
        return;
    }
    [[[NSURLSession sharedSession] dataTaskWithRequest:request
        completionHandler:^(NSData *data, NSURLResponse *response, NSError *error) {
            if (error) {
                [self finishRequestWithResponse:@{} error:error completion:completion];
                return;
            }
            NSDictionary *payload = [NSJSONSerialization JSONObjectWithData:data ?: [NSData data]
                options:NSJSONReadingFragmentsAllowed error:nil];
            if (![payload isKindOfClass:NSDictionary.class]) payload = @{};
            NSInteger status = [(NSHTTPURLResponse *)response statusCode];
            if (status < 200 || status >= 300) {
                NSString *message = payload[@"message"] ?: [NSString stringWithFormat:@"HTTP %ld", (long)status];
                [self finishRequestWithResponse:@{} error:[NSError errorWithDomain:@"MeetHourAPI" code:status
                    userInfo:@{NSLocalizedDescriptionKey: message}] completion:completion];
                return;
            }
            [self finishRequestWithResponse:payload error:nil completion:completion];
        }] resume];
}

- (void)beginLoadingWithMessage:(NSString *)message {
    NSAssert(NSThread.isMainThread, @"API requests must be started on the main thread.");
    self.pendingRequestCount += 1;
    if (self.loadingOverlay) {
        self.loadingLabel.text = message;
        return;
    }

    UIView *overlay = [[UIView alloc] init];
    overlay.translatesAutoresizingMaskIntoConstraints = NO;
    overlay.backgroundColor = [UIColor colorWithWhite:0 alpha:0.25];
    [self.view addSubview:overlay];
    [NSLayoutConstraint activateConstraints:@[
        [overlay.leadingAnchor constraintEqualToAnchor:self.view.leadingAnchor],
        [overlay.trailingAnchor constraintEqualToAnchor:self.view.trailingAnchor],
        [overlay.topAnchor constraintEqualToAnchor:self.view.topAnchor],
        [overlay.bottomAnchor constraintEqualToAnchor:self.view.bottomAnchor]
    ]];

    UIView *card = [[UIView alloc] init];
    card.translatesAutoresizingMaskIntoConstraints = NO;
    card.backgroundColor = UIColor.whiteColor;
    card.layer.cornerRadius = 12;
    [overlay addSubview:card];

    UIStackView *content = [[UIStackView alloc] init];
    content.axis = UILayoutConstraintAxisHorizontal;
    content.alignment = UIStackViewAlignmentCenter;
    content.spacing = 12;
    content.translatesAutoresizingMaskIntoConstraints = NO;
    [card addSubview:content];

    self.loadingIndicator = [[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleMedium];
    self.loadingIndicator.color = MHColor(37, 99, 235);
    [content addArrangedSubview:self.loadingIndicator];
    self.loadingLabel = [self label:message size:15 color:MHColor(15, 23, 42) weight:UIFontWeightMedium];
    self.loadingLabel.numberOfLines = 0;
    [content addArrangedSubview:self.loadingLabel];

    [NSLayoutConstraint activateConstraints:@[
        [card.centerXAnchor constraintEqualToAnchor:overlay.centerXAnchor],
        [card.centerYAnchor constraintEqualToAnchor:overlay.centerYAnchor],
        [card.widthAnchor constraintLessThanOrEqualToAnchor:overlay.widthAnchor constant:-48],
        [content.leadingAnchor constraintEqualToAnchor:card.leadingAnchor constant:20],
        [content.trailingAnchor constraintEqualToAnchor:card.trailingAnchor constant:-20],
        [content.topAnchor constraintEqualToAnchor:card.topAnchor constant:16],
        [content.bottomAnchor constraintEqualToAnchor:card.bottomAnchor constant:-16]
    ]];

    self.loadingOverlay = overlay;
    [self.loadingIndicator startAnimating];
}

- (void)finishRequestWithResponse:(NSDictionary *)response
                             error:(NSError *)error
                        completion:(void (^)(NSDictionary *response, NSError *error))completion {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.pendingRequestCount > 0) self.pendingRequestCount -= 1;
        if (self.pendingRequestCount == 0) {
            [self.loadingIndicator stopAnimating];
            [self.loadingOverlay removeFromSuperview];
            self.loadingOverlay = nil;
            self.loadingIndicator = nil;
            self.loadingLabel = nil;
        }
        completion(response, error);
    });
}

- (UILabel *)label:(NSString *)text size:(CGFloat)size color:(UIColor *)color weight:(UIFontWeight)weight {
    UILabel *label = [[UILabel alloc] init];
    label.text = text;
    label.font = [UIFont systemFontOfSize:size weight:weight];
    label.textColor = color;
    label.numberOfLines = 0;
    return label;
}

- (UITextField *)input:(NSString *)placeholder {
    UITextField *field = [[UITextField alloc] init];
    field.placeholder = placeholder;
    field.font = [UIFont systemFontOfSize:16];
    field.textColor = MHColor(15, 23, 42);
    field.borderStyle = UITextBorderStyleRoundedRect;
    field.returnKeyType = UIReturnKeyDone;
    field.delegate = self;
    [field.heightAnchor constraintEqualToConstant:48].active = YES;
    return field;
}

- (UIView *)switchRow:(NSString *)title control:(UISwitch *)control {
    UILabel *label = [self label:title size:15 color:MHColor(15, 23, 42) weight:UIFontWeightRegular];
    UIStackView *row = [[UIStackView alloc] initWithArrangedSubviews:@[label, [UIView new], control]];
    row.alignment = UIStackViewAlignmentCenter;
    return row;
}

- (UIView *)notice:(NSString *)text {
    UIView *container = [[UIView alloc] init];
    container.backgroundColor = MHColor(254, 243, 199);
    container.layer.cornerRadius = 10;
    UILabel *label = [self label:text size:14 color:MHColor(180, 83, 9) weight:UIFontWeightRegular];
    label.translatesAutoresizingMaskIntoConstraints = NO;
    [container addSubview:label];
    [NSLayoutConstraint activateConstraints:@[
        [label.leadingAnchor constraintEqualToAnchor:container.leadingAnchor constant:12],
        [label.trailingAnchor constraintEqualToAnchor:container.trailingAnchor constant:-12],
        [label.topAnchor constraintEqualToAnchor:container.topAnchor constant:10],
        [label.bottomAnchor constraintEqualToAnchor:container.bottomAnchor constant:-10]
    ]];
    return container;
}

- (UIButton *)actionButton:(NSString *)title action:(SEL)action {
    UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
    [button setTitle:title forState:UIControlStateNormal];
    [button setTitleColor:UIColor.whiteColor forState:UIControlStateNormal];
    button.titleLabel.font = [UIFont systemFontOfSize:16 weight:UIFontWeightSemibold];
    button.backgroundColor = MHColor(37, 99, 235);
    button.layer.cornerRadius = 10;
    [button.heightAnchor constraintEqualToConstant:48].active = YES;
    [button addTarget:self action:action forControlEvents:UIControlEventTouchUpInside];
    return button;
}

- (void)showMessage:(NSString *)title message:(NSString *)message {
    UIAlertController *alert = [UIAlertController alertControllerWithTitle:title
                                                                   message:message
                                                            preferredStyle:UIAlertControllerStyleAlert];
    [alert addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:nil]];
    [self presentViewController:alert animated:YES completion:nil];
}

@end
