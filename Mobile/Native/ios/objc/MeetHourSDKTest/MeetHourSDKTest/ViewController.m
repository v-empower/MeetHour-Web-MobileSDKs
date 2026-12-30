//
//  ViewController.m
//  MeetHourSDKTest
//
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Join screen: a meeting ID, a JWT from your token backend (or none, as a guest) and the conference options.
//  The other tabs use the Meet Hour REST SDK (MeetHourAPI). No Meet Hour client secret or password is in this app:
//  POST <backend>/jwt returns the meeting JWT.

#import "ViewController.h"
#import "ConferenceViewController.h"

// Colours of the shared examples design (Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart).
static UIColor *MHColor(NSInteger red, NSInteger green, NSInteger blue) {
    return [UIColor colorWithRed:red / 255.0 green:green / 255.0 blue:blue / 255.0 alpha:1.0];
}
// The Meet Hour dashboard's palette (the same as Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart).
#define MH_PRIMARY MHColor(0x4B, 0x67, 0x90)
#define MH_BACKGROUND MHColor(0xF1, 0xF5, 0xF9)
#define MH_BORDER MHColor(0xD8, 0xDE, 0xE8)
#define MH_TEXT MHColor(0x1E, 0x29, 0x3B)
#define MH_MUTED MHColor(0x5B, 0x66, 0x78)
#define MH_DANGER MHColor(0xA6, 0x1B, 0x1B)
#define MH_DANGER_SOFT MHColor(0xFF, 0xE3, 0xE3)

/// Reads a meeting ID from an ID or a link such as https://meethour.io/MHR123456?pcode=…
static NSString *MHMeetingIdFromInput(NSString *input) {
    NSString *value = [input ?: @"" stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if ([value hasPrefix:@"http"]) {
        NSURL *url = [NSURL URLWithString:value];
        for (NSString *part in url.pathComponents.reverseObjectEnumerator) {
            if (part.length > 0 && ![part isEqualToString:@"/"]) {
                return part;
            }
        }
    }
    return value;
}

@interface ViewController ()
@property (nonatomic, strong) UITextField *meetingInput;
@property (nonatomic, strong) UITextField *nameInput;
@property (nonatomic, strong) UITextField *backendInput;
@property (nonatomic, strong) UISegmentedControl *joinAs;
@property (nonatomic, strong) UISwitch *audioMutedSwitch;
@property (nonatomic, strong) UISwitch *videoMutedSwitch;
@property (nonatomic, strong) UISwitch *audioOnlySwitch;
@property (nonatomic, strong) UISwitch *prejoinSwitch;
@property (nonatomic, strong) UISwitch *hideInviteSwitch;
@property (nonatomic, strong) UILabel *statusLabel;
@property (nonatomic, strong) UIButton *joinButton;
@property (nonatomic, strong) UIActivityIndicatorView *spinner;
@property (nonatomic, copy) NSString *joinToken;
@property (nonatomic, copy) NSString *meetingPcode;
@property (nonatomic, copy) NSString *joinLabel;
@end

@implementation ViewController

- (void)viewDidLoad {
    [super viewDidLoad];
    // The storyboard scene's views are replaced by the screen built below (the outlets stay declared so the
    // storyboard still loads).
    for (UIView *subview in [self.view.subviews copy]) {
        [subview removeFromSuperview];
    }
    self.view.backgroundColor = MH_BACKGROUND;
    [self buildScreen];

    NSUserDefaults *defaults = NSUserDefaults.standardUserDefaults;
    self.meetingInput.text = [defaults stringForKey:@"meeting_id"];
    self.nameInput.text = [defaults stringForKey:@"display_name"];
    NSString *savedBackend = [defaults stringForKey:@"backend_url"];
    self.backendInput.text = savedBackend ?: [NSBundle.mainBundle objectForInfoDictionaryKey:@"MeetHourBackendURL"];

    UITapGestureRecognizer *tap = [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(dismissKeyboard)];
    tap.cancelsTouchesInView = NO;
    [self.view addGestureRecognizer:tap];
}

/// White status bar text over the blue header.
- (UIStatusBarStyle)preferredStatusBarStyle {
    return UIStatusBarStyleLightContent;
}

- (void)dismissKeyboard {
    [self.view endEditing:YES];
}

#pragma mark - Layout

- (void)buildScreen {
    UIView *view = self.view;

    // Blue header from the top of the screen (under the status bar) with the logo and the stack name.
    UIView *header = [[UIView alloc] init];
    header.backgroundColor = MH_PRIMARY;
    header.translatesAutoresizingMaskIntoConstraints = NO;
    [view addSubview:header];
    UIImageView *logo = [[UIImageView alloc] initWithImage:[UIImage imageNamed:@"MeetHour_logo_white"]];
    logo.contentMode = UIViewContentModeScaleAspectFit;
    logo.isAccessibilityElement = YES;
    logo.accessibilityLabel = @"Meet Hour";
    UILabel *stackName = [self label:@"SDK example · iOS Objective-C" size:13 weight:UIFontWeightRegular
                               color:[UIColor.whiteColor colorWithAlphaComponent:0.8]];
    [stackName setContentHuggingPriority:UILayoutPriorityRequired forAxis:UILayoutConstraintAxisHorizontal];
    UIStackView *headerRow = [[UIStackView alloc] initWithArrangedSubviews:@[logo, [[UIView alloc] init], stackName]];
    headerRow.alignment = UIStackViewAlignmentCenter;
    headerRow.translatesAutoresizingMaskIntoConstraints = NO;
    [header addSubview:headerRow];

    // White bar with the Join button, pinned above the home indicator and the keyboard.
    UIView *bottomBackground = [[UIView alloc] init];
    bottomBackground.backgroundColor = UIColor.whiteColor;
    bottomBackground.translatesAutoresizingMaskIntoConstraints = NO;
    [view addSubview:bottomBackground];
    UIView *hairline = [[UIView alloc] init];
    hairline.backgroundColor = MH_BORDER;
    hairline.translatesAutoresizingMaskIntoConstraints = NO;
    [bottomBackground addSubview:hairline];
    UIStackView *bottomBar = [[UIStackView alloc] init];
    bottomBar.axis = UILayoutConstraintAxisVertical;
    bottomBar.spacing = 10;
    bottomBar.translatesAutoresizingMaskIntoConstraints = NO;
    [view addSubview:bottomBar];

    [NSLayoutConstraint activateConstraints:@[
        [header.topAnchor constraintEqualToAnchor:view.topAnchor],
        [header.leadingAnchor constraintEqualToAnchor:view.leadingAnchor],
        [header.trailingAnchor constraintEqualToAnchor:view.trailingAnchor],
        [headerRow.topAnchor constraintEqualToAnchor:view.safeAreaLayoutGuide.topAnchor constant:12],
        [headerRow.bottomAnchor constraintEqualToAnchor:header.bottomAnchor constant:-14],
        [headerRow.leadingAnchor constraintEqualToAnchor:view.safeAreaLayoutGuide.leadingAnchor constant:16],
        [headerRow.trailingAnchor constraintEqualToAnchor:view.safeAreaLayoutGuide.trailingAnchor constant:-16],
        [logo.heightAnchor constraintEqualToConstant:24],
        [logo.widthAnchor constraintEqualToConstant:134],
        [bottomBar.bottomAnchor constraintEqualToAnchor:view.keyboardLayoutGuide.topAnchor constant:-12],
        [bottomBar.leadingAnchor constraintEqualToAnchor:view.safeAreaLayoutGuide.leadingAnchor constant:16],
        [bottomBar.trailingAnchor constraintEqualToAnchor:view.safeAreaLayoutGuide.trailingAnchor constant:-16],
        [bottomBackground.topAnchor constraintEqualToAnchor:bottomBar.topAnchor constant:-12],
        [bottomBackground.bottomAnchor constraintEqualToAnchor:view.bottomAnchor],
        [bottomBackground.leadingAnchor constraintEqualToAnchor:view.leadingAnchor],
        [bottomBackground.trailingAnchor constraintEqualToAnchor:view.trailingAnchor],
        [hairline.topAnchor constraintEqualToAnchor:bottomBackground.topAnchor],
        [hairline.leadingAnchor constraintEqualToAnchor:bottomBackground.leadingAnchor],
        [hairline.trailingAnchor constraintEqualToAnchor:bottomBackground.trailingAnchor],
        [hairline.heightAnchor constraintEqualToConstant:1.0 / UIScreen.mainScreen.scale],
    ]];

    UIScrollView *scroll = [[UIScrollView alloc] init];
    scroll.translatesAutoresizingMaskIntoConstraints = NO;
    scroll.keyboardDismissMode = UIScrollViewKeyboardDismissModeInteractive;
    [self.view addSubview:scroll];

    UIStackView *stack = [[UIStackView alloc] init];
    stack.axis = UILayoutConstraintAxisVertical;
    stack.spacing = 16;
    stack.translatesAutoresizingMaskIntoConstraints = NO;
    [scroll addSubview:stack];

    [NSLayoutConstraint activateConstraints:@[
        [scroll.topAnchor constraintEqualToAnchor:header.bottomAnchor],
        [scroll.bottomAnchor constraintEqualToAnchor:bottomBackground.topAnchor],
        [scroll.leadingAnchor constraintEqualToAnchor:self.view.leadingAnchor],
        [scroll.trailingAnchor constraintEqualToAnchor:self.view.trailingAnchor],
        [stack.topAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.topAnchor constant:16],
        [stack.bottomAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.bottomAnchor constant:-32],
        [stack.leadingAnchor constraintEqualToAnchor:scroll.frameLayoutGuide.leadingAnchor constant:16],
        [stack.trailingAnchor constraintEqualToAnchor:scroll.frameLayoutGuide.trailingAnchor constant:-16],
    ]];

    UILabel *title = [self label:@"Join" size:24 weight:UIFontWeightBold color:MH_TEXT];
    title.accessibilityTraits = UIAccessibilityTraitHeader;
    UIStackView *heading = [[UIStackView alloc] initWithArrangedSubviews:@[
        title,
        [self label:@"Choose a meeting and how you want to join." size:15 weight:UIFontWeightRegular color:MH_MUTED],
    ]];
    heading.axis = UILayoutConstraintAxisVertical;
    heading.spacing = 4;
    [stack addArrangedSubview:heading];

    self.meetingInput = [self field:@"Meeting ID or meeting link" keyboard:UIKeyboardTypeURL];
    self.nameInput = [self field:@"Your name (optional)" keyboard:UIKeyboardTypeDefault];
    self.joinAs = [[UISegmentedControl alloc] initWithItems:@[@"Moderator", @"Guest"]];
    self.joinAs.selectedSegmentIndex = 0;
    self.joinAs.selectedSegmentTintColor = MH_PRIMARY;
    [self.joinAs setTitleTextAttributes:@{NSForegroundColorAttributeName: UIColor.whiteColor,
                                          NSFontAttributeName: [UIFont systemFontOfSize:15 weight:UIFontWeightSemibold]}
                               forState:UIControlStateSelected];
    [self.joinAs setTitleTextAttributes:@{NSForegroundColorAttributeName: MH_TEXT,
                                          NSFontAttributeName: [UIFont systemFontOfSize:15]}
                               forState:UIControlStateNormal];
    [self.joinAs.heightAnchor constraintEqualToConstant:40].active = YES;
    [stack addArrangedSubview:[self card:@"Meeting" rows:@[
        self.meetingInput,
        self.nameInput,
        [self label:@"Join as" size:13 weight:UIFontWeightSemibold color:MH_MUTED],
        self.joinAs,
        [self label:@"Moderator: a JWT from your token backend. Guest: no JWT, like opening the meeting link."
               size:13 weight:UIFontWeightRegular color:MH_MUTED],
    ]]];

    self.audioMutedSwitch = [self toggle:YES];
    self.videoMutedSwitch = [self toggle:NO];
    self.audioOnlySwitch = [self toggle:NO];
    self.prejoinSwitch = [self toggle:YES];
    self.hideInviteSwitch = [self toggle:YES];
    [stack addArrangedSubview:[self card:@"Conference options" rows:@[
        [self row:@"Start with the microphone off" toggle:self.audioMutedSwitch],
        [self row:@"Start with the camera off" toggle:self.videoMutedSwitch],
        [self row:@"Audio only" toggle:self.audioOnlySwitch],
        [self row:@"Show the pre-join page" toggle:self.prejoinSwitch],
        [self row:@"Hide invite functions" toggle:self.hideInviteSwitch],
    ]]];

    self.backendInput = [self field:@"Token backend URL" keyboard:UIKeyboardTypeURL];
    [stack addArrangedSubview:[self card:@"Token backend" rows:@[
        [self label:@"The app asks POST <backend>/jwt for a meeting JWT. The backend keeps your Meet Hour credentials; none are in this app. On the simulator, localhost is your computer."
               size:14 weight:UIFontWeightRegular color:MH_MUTED],
        self.backendInput,
    ]]];

    self.statusLabel = [self label:@"" size:14 weight:UIFontWeightRegular color:MH_DANGER];
    self.statusLabel.backgroundColor = MH_DANGER_SOFT;
    self.statusLabel.layer.cornerRadius = 10;
    self.statusLabel.clipsToBounds = YES;
    self.statusLabel.hidden = YES;
    [bottomBar addArrangedSubview:self.statusLabel];

    self.joinButton = [UIButton buttonWithType:UIButtonTypeSystem];
    [self.joinButton setTitle:@"Join meeting" forState:UIControlStateNormal];
    [self.joinButton setTitleColor:UIColor.whiteColor forState:UIControlStateNormal];
    self.joinButton.titleLabel.font = [UIFont systemFontOfSize:16 weight:UIFontWeightSemibold];
    self.joinButton.backgroundColor = MH_PRIMARY;
    self.joinButton.layer.cornerRadius = 10;
    [self.joinButton.heightAnchor constraintEqualToConstant:50].active = YES;
    [self.joinButton addTarget:self action:@selector(join) forControlEvents:UIControlEventTouchUpInside];
    [bottomBar addArrangedSubview:self.joinButton];

    self.spinner = [[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleMedium];
    self.spinner.hidesWhenStopped = YES;
    self.spinner.color = MH_PRIMARY;
    [bottomBar addArrangedSubview:self.spinner];
}

- (UIView *)card:(NSString *)title rows:(NSArray<UIView *> *)rows {
    NSMutableArray *views = [NSMutableArray arrayWithObject:[self label:title size:18 weight:UIFontWeightBold color:MH_TEXT]];
    [views addObjectsFromArray:rows];
    UIStackView *box = [[UIStackView alloc] initWithArrangedSubviews:views];
    box.axis = UILayoutConstraintAxisVertical;
    box.spacing = 10;
    box.layoutMarginsRelativeArrangement = YES;
    box.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(16, 16, 16, 16);
    box.backgroundColor = UIColor.whiteColor;
    box.layer.cornerRadius = 16;
    box.layer.borderWidth = 1;
    box.layer.borderColor = MH_BORDER.CGColor;
    return box;
}

- (UIView *)row:(NSString *)text toggle:(UISwitch *)toggle {
    toggle.accessibilityLabel = text;
    UIStackView *row = [[UIStackView alloc] initWithArrangedSubviews:@[
        [self label:text size:15 weight:UIFontWeightRegular color:MH_TEXT], toggle,
    ]];
    row.alignment = UIStackViewAlignmentCenter;
    return row;
}

- (UISwitch *)toggle:(BOOL)on {
    UISwitch *toggle = [[UISwitch alloc] init];
    toggle.on = on;
    toggle.onTintColor = MH_PRIMARY;
    return toggle;
}

- (UILabel *)label:(NSString *)text size:(CGFloat)size weight:(UIFontWeight)weight color:(UIColor *)color {
    UILabel *label = [[UILabel alloc] init];
    label.text = text;
    label.numberOfLines = 0;
    label.font = [UIFont systemFontOfSize:size weight:weight];
    label.textColor = color;
    return label;
}

- (MHTextField *)field:(NSString *)placeholder keyboard:(UIKeyboardType)keyboard {
    MHTextField *field = [[MHTextField alloc] init];
    field.placeholder = placeholder;
    field.accessibilityLabel = placeholder;
    field.keyboardType = keyboard;
    field.autocapitalizationType = UITextAutocapitalizationTypeNone;
    field.autocorrectionType = UITextAutocorrectionTypeNo;
    field.edgeInsets = UIEdgeInsetsMake(0, 12, 0, 12);
    field.backgroundColor = UIColor.whiteColor;
    field.layer.cornerRadius = 10;
    field.layer.borderWidth = 1;
    field.layer.borderColor = MH_BORDER.CGColor;
    field.delegate = self;
    [field.heightAnchor constraintEqualToConstant:48].active = YES;
    return field;
}

#pragma mark - Join

- (void)join {
    [self.view endEditing:YES];
    NSString *room = MHMeetingIdFromInput(self.meetingInput.text);
    NSString *backend = [self.backendInput.text ?: @"" stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
    BOOL asModerator = self.joinAs.selectedSegmentIndex == 0;
    if (room.length == 0) {
        [self showError:@"Enter a meeting ID or link."];
        return;
    }
    if (asModerator && backend.length == 0) {
        [self showError:@"Enter the token backend URL, or join as a guest."];
        return;
    }
    NSUserDefaults *defaults = NSUserDefaults.standardUserDefaults;
    [defaults setObject:room forKey:@"meeting_id"];
    [defaults setObject:self.nameInput.text forKey:@"display_name"];
    [defaults setObject:backend forKey:@"backend_url"];
    self.room = room;

    self.joinLabel = nil;
    if (!asModerator) {
        self.joinToken = nil;
        self.meetingPcode = @"";
        [self performSegueWithIdentifier:@"joinConference" sender:self];
        return;
    }
    [self setBusy:YES];
    [self fetchMeetingJWT:room backend:backend completion:^(NSString *jwt, NSString *pcode, NSString *error) {
        [self setBusy:NO];
        if (error) {
            [self showError:error];
            return;
        }
        self.joinToken = jwt;
        self.meetingPcode = pcode;
        [self performSegueWithIdentifier:@"joinConference" sender:self];
    }];
}

/// POST {backend}/jwt with {"meeting_id": "..."} -> {"jwt": "...", "pcode": "..."}. Calls back on the main queue.
- (void)fetchMeetingJWT:(NSString *)meetingId
                backend:(NSString *)backend
             completion:(void (^)(NSString *jwt, NSString *pcode, NSString *error))completion {
    NSString *base = [backend hasSuffix:@"/"] ? [backend substringToIndex:backend.length - 1] : backend;
    NSURL *url = [NSURL URLWithString:[base stringByAppendingString:@"/jwt"]];
    if (!url) {
        completion(nil, nil, @"The token backend URL is not valid.");
        return;
    }
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url
                                                           cachePolicy:NSURLRequestReloadIgnoringLocalCacheData
                                                       timeoutInterval:20];
    request.HTTPMethod = @"POST";
    [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
    [request setValue:@"application/json" forHTTPHeaderField:@"Accept"];
    request.HTTPBody = [NSJSONSerialization dataWithJSONObject:@{@"meeting_id": meetingId} options:0 error:nil];

    [[NSURLSession.sharedSession dataTaskWithRequest:request
                                   completionHandler:^(NSData *data, NSURLResponse *response, NSError *error) {
        NSString *jwt = nil, *pcode = @"", *failure = nil;
        NSInteger status = [response isKindOfClass:NSHTTPURLResponse.class] ? ((NSHTTPURLResponse *)response).statusCode : 0;
        NSDictionary *json = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
        if (![json isKindOfClass:NSDictionary.class]) {
            json = @{};
        }
        if (error) {
            failure = [NSString stringWithFormat:@"Could not reach the token backend (%@).", error.localizedDescription];
        } else if (status >= 400 || [json[@"success"] isEqual:@NO]) {
            failure = [NSString stringWithFormat:@"Token backend: %@", json[@"message"] ?: json[@"error"] ?: @(status)];
        } else if (![json[@"jwt"] isKindOfClass:NSString.class] || [json[@"jwt"] length] == 0) {
            failure = @"The token backend answered without a jwt.";
        } else {
            jwt = json[@"jwt"];
            pcode = [json[@"pcode"] isKindOfClass:NSString.class] ? json[@"pcode"] : @"";
        }
        dispatch_async(dispatch_get_main_queue(), ^{
            completion(jwt, pcode, failure);
        });
    }] resume];
}

- (void)joinMeeting:(NSString *)meetingId jwt:(NSString *)jwt pcode:(NSString *)pcode label:(NSString *)label {
    self.meetingInput.text = meetingId;
    self.statusLabel.hidden = YES;
    if (jwt.length == 0) {
        return;
    }
    self.room = meetingId;
    self.joinToken = jwt;
    self.meetingPcode = pcode ?: @"";
    self.joinLabel = label;
    [self performSegueWithIdentifier:@"joinConference" sender:self];
}

- (void)prepareForSegue:(UIStoryboardSegue *)segue sender:(id)sender {
    if ([segue.identifier isEqualToString:@"joinConference"]) {
        ConferenceViewController *vc = segue.destinationViewController;
        vc.room = self.room;
        vc.jwtToken = self.joinToken;
        vc.pcode = self.meetingPcode ?: @"";
        vc.subject = self.joinLabel;
        vc.serverUrl = [NSBundle.mainBundle objectForInfoDictionaryKey:@"MeetHourServerURL"] ?: @"https://meethour.io";
        vc.displayName = self.nameInput.text.length > 0 ? self.nameInput.text : nil;
        vc.isAudioMuted = self.audioMutedSwitch.isOn;
        vc.isVideoOn = self.videoMutedSwitch.isOn;
        vc.audioOnly = self.audioOnlySwitch.isOn;
        vc.prejoinPageEnabled = self.prejoinSwitch.isOn;
        vc.disableInviteFunctions = self.hideInviteSwitch.isOn;
    }
}

- (BOOL)shouldPerformSegueWithIdentifier:(NSString *)identifier sender:(id)sender {
    // Storyboard-triggered joins go through -join, which fetches the JWT first.
    return sender == self;
}

- (void)setBusy:(BOOL)busy {
    self.joinButton.enabled = !busy;
    [self.joinButton setTitle:busy ? @"Getting a JWT from your backend…" : @"Join meeting" forState:UIControlStateNormal];
    busy ? [self.spinner startAnimating] : [self.spinner stopAnimating];
}

- (void)showError:(NSString *)message {
    self.statusLabel.text = [NSString stringWithFormat:@"  %@  ", message];
    self.statusLabel.hidden = NO;
}

- (BOOL)textFieldShouldReturn:(UITextField *)textField {
    [textField resignFirstResponder];
    return YES;
}

// Actions the original storyboard scene was connected to.
- (IBAction)aMethodAudio:(UISwitch *)sender {
    self.isAudio = sender.isOn;
}

- (IBAction)aMethodVideo:(UISwitch *)sender {
    self.isVideoOn = sender.isOn;
}

@end
