//
//  MHMoreViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  The More tab and the Settings page.

#import "MHPages.h"

@interface MHMoreViewController ()
@property (nonatomic, copy) NSArray<NSArray *> *sections;
@end

@implementation MHMoreViewController

- (instancetype)init {
    if ((self = [super initWithStyle:UITableViewStyleInsetGrouped])) {
        self.title = @"More";
        // Section title, then (title, SF Symbol, page class) rows, as the web examples' sidebar groups them.
        _sections = @[
            @[@"People", @[@"Contacts", @"person.2", MHContactsViewController.class], @[@"Hosts", @"person.badge.key", MHHostsViewController.class]],
            @[@"Content", @[@"Recordings", @"film", MHRecordingsViewController.class], @[@"Transcriptions", @"text.quote", MHTranscriptionsViewController.class]],
            @[@"Insights", @[@"Analytics", @"chart.bar", MHAnalyticsViewController.class]],
            @[@"Webinars", @[@"Webinars", @"person.3.sequence", MHWebinarsViewController.class]],
            @[@"Account", @[@"Subscription", @"creditcard", MHSubscriptionViewController.class], @[@"Notifications", @"bell", MHNotificationsViewController.class]],
            @[@"Developer", @[@"Webhooks", @"arrow.triangle.branch", MHWebhooksViewController.class], @[@"API Explorer", @"terminal", MHExplorerViewController.class]],
            @[@"Settings", @[@"Settings", @"gearshape", MHSettingsViewController.class]],
        ];
    }
    return self;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    self.tableView.backgroundColor = MHTheme.background;
    [self.tableView registerClass:UITableViewCell.class forCellReuseIdentifier:@"cell"];
    UIImageView *logo = [[UIImageView alloc] initWithImage:[UIImage imageNamed:@"MeetHour_logo_white"]];
    logo.contentMode = UIViewContentModeScaleAspectFit;
    logo.frame = CGRectMake(0, 0, 134, 24);
    logo.isAccessibilityElement = YES;
    logo.accessibilityLabel = @"Meet Hour";
    self.navigationItem.titleView = logo;
    self.navigationItem.backButtonTitle = @"More";
}

- (NSInteger)numberOfSectionsInTableView:(UITableView *)tableView {
    return self.sections.count;
}

- (NSString *)tableView:(UITableView *)tableView titleForHeaderInSection:(NSInteger)section {
    return self.sections[section][0];
}

- (NSInteger)tableView:(UITableView *)tableView numberOfRowsInSection:(NSInteger)section {
    return self.sections[section].count - 1;
}

- (UITableViewCell *)tableView:(UITableView *)tableView cellForRowAtIndexPath:(NSIndexPath *)indexPath {
    NSArray *row = self.sections[indexPath.section][indexPath.row + 1];
    UITableViewCell *cell = [tableView dequeueReusableCellWithIdentifier:@"cell" forIndexPath:indexPath];
    UIListContentConfiguration *content = cell.defaultContentConfiguration;
    content.text = row[0];
    content.image = [UIImage systemImageNamed:row[1]];
    content.imageProperties.tintColor = MHTheme.primary;
    cell.contentConfiguration = content;
    cell.accessoryType = UITableViewCellAccessoryDisclosureIndicator;
    return cell;
}

- (void)tableView:(UITableView *)tableView didSelectRowAtIndexPath:(NSIndexPath *)indexPath {
    [tableView deselectRowAtIndexPath:indexPath animated:YES];
    Class page = self.sections[indexPath.section][indexPath.row + 1][2];
    [self.navigationController pushViewController:[[page alloc] init] animated:YES];
}

@end

#pragma mark - Settings

@implementation MHSettingsViewController

- (instancetype)init {
    self = [super initWithTitle:@"Settings" subtitle:@"Your Meet Hour developer credentials. They stay on this server." icon:@"gearshape"
                        methods:@[@"POST {backend}/token", @"account.getUserDetails"]];
    self.needsConnection = NO;
    return self;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(refresh) name:MHSessionDidChangeNotification object:nil];
}

- (void)refresh {
    [self clearContent];
    MHSession *session = MHSession.shared;
    UITextField *backend = MHField(@"Token backend URL", session.backendURL);
    backend.keyboardType = UIKeyboardTypeURL;
    UITextField *api = MHField(@"https://api.meethour.io", session.apiURL);
    api.keyboardType = UIKeyboardTypeURL;
    UIView *status;
    if (session.connecting) status = MHAlertView(MHToneInfo, @"Connecting…");
    else if (session.isConnected) status = MHAlertView(MHToneSuccess, session.userEmail.length ? [NSString stringWithFormat:@"Connected as %@", session.userEmail] : @"Connected");
    else status = MHAlertView(session.connectError ? MHToneDanger : MHToneMuted, session.connectError ?: @"Not connected");

    NSMutableArray *buttons = [NSMutableArray arrayWithObject:MHButton(@"Save & connect", MHButtonStylePrimary, ^{
        [session saveBackendURL:backend.text ?: @""];
        [session saveApiURL:api.text ?: @""];
        [session connectWithCompletion:nil];
    })];
    if (session.isConnected) {
        [buttons addObject:MHButton(@"Disconnect", MHButtonStyleSecondary, ^{ [session disconnect]; })];
    }
    [self addContent:MHCard([@[MHTitle(@"Connection"), status, MHLabeled(@"Token backend URL", backend),
                               MHHint(@"On the simulator, localhost is your computer. The Node.js example's /api is a token backend."),
                               MHLabeled(@"Meet Hour API server", api),
                               MHHint(@"Where the app sends API calls with the access token. Change it to use a local API.")]
                             arrayByAddingObjectsFromArray:buttons])];

    [self addContent:MHCard(@[MHTitle(@"How this app signs in"),
        MHHint(@"Your client ID, client secret, username and password stay in the backend's .env. The app asks POST {backend}/token for an access token, keeps it in memory, and calls the API with the Meet Hour REST SDK. For joining, POST {backend}/jwt returns a meeting JWT."),
        MHKeyValue(@"Conference", [NSBundle.mainBundle objectForInfoDictionaryKey:@"MeetHourServerURL"] ?: @"https://meethour.io"),
        MHKeyValue(@"SDK", [NSString stringWithFormat:@"MeetHourAPI %@", MeetHourClient.sdkVersion])])];
}

@end
