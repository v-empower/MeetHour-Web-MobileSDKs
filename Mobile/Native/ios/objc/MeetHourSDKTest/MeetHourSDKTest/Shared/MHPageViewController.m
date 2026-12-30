//
//  MHPageViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHPageViewController.h"

void MHStyleNavigationBar(UINavigationController *navigation) {
    UINavigationBarAppearance *appearance = [[UINavigationBarAppearance alloc] init];
    [appearance configureWithOpaqueBackground];
    appearance.backgroundColor = MHTheme.primary;
    appearance.shadowColor = UIColor.clearColor;
    appearance.titleTextAttributes = @{NSForegroundColorAttributeName: UIColor.whiteColor,
                                       NSFontAttributeName: [UIFont systemFontOfSize:17 weight:UIFontWeightSemibold]};
    navigation.navigationBar.standardAppearance = appearance;
    navigation.navigationBar.scrollEdgeAppearance = appearance;
    navigation.navigationBar.compactAppearance = appearance;
    navigation.navigationBar.tintColor = UIColor.whiteColor;
}

@interface MHPageViewController ()
@property (nonatomic, copy) NSString *pageTitle;
@property (nonatomic, copy) NSString *subtitle;
@property (nonatomic, copy) NSString *icon;
@property (nonatomic, strong) UIScrollView *scrollView;
@property (nonatomic, strong) UIStackView *contentStack;
@property (nonatomic, strong) UIStackView *alertStack;
@property (nonatomic, strong) UIStackView *apiBody;
@property (nonatomic, strong) UIButton *apiToggle;
@property (nonatomic) BOOL loadedOnce;
@property (nonatomic) BOOL wasConnected;
@end

@implementation MHPageViewController

- (instancetype)initWithTitle:(NSString *)title subtitle:(NSString *)subtitle icon:(NSString *)icon methods:(NSArray<NSString *> *)methods {
    if ((self = [super initWithNibName:nil bundle:nil])) {
        _pageTitle = [title copy];
        _subtitle = [subtitle copy];
        _icon = [icon copy];
        _sdkMethods = [methods copy];
        _needsConnection = YES;
        self.title = title;
    }
    return self;
}

- (void)dealloc {
    [NSNotificationCenter.defaultCenter removeObserver:self];
}

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = MHTheme.background;

    self.scrollView = [[UIScrollView alloc] init];
    self.scrollView.keyboardDismissMode = UIScrollViewKeyboardDismissModeInteractive;
    self.scrollView.alwaysBounceVertical = YES;
    self.scrollView.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:self.scrollView];
    UIRefreshControl *refresh = [[UIRefreshControl alloc] init];
    MHWeakSelf;
    [refresh addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
        [(UIRefreshControl *)a.sender endRefreshing];
        [weakSelf reload];
    }] forControlEvents:UIControlEventValueChanged];
    self.scrollView.refreshControl = refresh;

    UIStackView *column = MHVStack(@[], 16);
    column.translatesAutoresizingMaskIntoConstraints = NO;
    [self.scrollView addSubview:column];
    [NSLayoutConstraint activateConstraints:@[
        [self.scrollView.topAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.topAnchor],
        [self.scrollView.bottomAnchor constraintEqualToAnchor:self.view.keyboardLayoutGuide.topAnchor],
        [self.scrollView.leadingAnchor constraintEqualToAnchor:self.view.leadingAnchor],
        [self.scrollView.trailingAnchor constraintEqualToAnchor:self.view.trailingAnchor],
        [column.topAnchor constraintEqualToAnchor:self.scrollView.contentLayoutGuide.topAnchor constant:16],
        [column.bottomAnchor constraintEqualToAnchor:self.scrollView.contentLayoutGuide.bottomAnchor constant:-24],
        [column.leadingAnchor constraintEqualToAnchor:self.scrollView.frameLayoutGuide.leadingAnchor constant:16],
        [column.trailingAnchor constraintEqualToAnchor:self.scrollView.frameLayoutGuide.trailingAnchor constant:-16],
    ]];

    // Header card: icon chip, title and subtitle.
    UILabel *title = MHLabel(self.pageTitle, 22, UIFontWeightBold, MHTheme.text);
    title.accessibilityTraits = UIAccessibilityTraitHeader;
    UIStackView *texts = MHVStack(@[title, MHLabel(self.subtitle, 14, UIFontWeightRegular, MHTheme.muted)], 2);
    UIStackView *headerRow = MHHStack(@[MHIconChip(self.icon), texts], 14);
    [column addArrangedSubview:MHCard(@[headerRow])];

    self.alertStack = MHVStack(@[], 8);
    [column addArrangedSubview:self.alertStack];
    self.contentStack = MHVStack(@[], 16);
    [column addArrangedSubview:self.contentStack];
    [column addArrangedSubview:[self apiPanel]];

    UITapGestureRecognizer *tap = [[UITapGestureRecognizer alloc] initWithTarget:self.view action:@selector(endEditing:)];
    tap.cancelsTouchesInView = NO;
    [self.view addGestureRecognizer:tap];

    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(sessionChanged) name:MHSessionDidChangeNotification object:nil];
}

- (void)viewWillAppear:(BOOL)animated {
    [super viewWillAppear:animated];
    [self updateNavigationItem];
    if (!self.loadedOnce) {
        self.loadedOnce = YES;
        self.wasConnected = MHSession.shared.isConnected;
        [self reload];
    }
}

- (void)sessionChanged {
    [self updateNavigationItem];
    BOOL connected = MHSession.shared.isConnected;
    if (connected != self.wasConnected && !MHSession.shared.connecting) {
        self.wasConnected = connected;
        if (self.isViewLoaded) [self reload];
    }
}

/// Tab roots show the logo and the connection badge; pushed pages show their title.
- (void)updateNavigationItem {
    if (self.navigationController.viewControllers.firstObject != self) return;
    UIImageView *logo = [[UIImageView alloc] initWithImage:[UIImage imageNamed:@"MeetHour_logo_white"]];
    logo.contentMode = UIViewContentModeScaleAspectFit;
    logo.frame = CGRectMake(0, 0, 134, 24);
    // The bar sizes a title view by its constraints (iOS 26 ignores the frame).
    logo.translatesAutoresizingMaskIntoConstraints = NO;
    [NSLayoutConstraint activateConstraints:@[[logo.widthAnchor constraintEqualToConstant:134], [logo.heightAnchor constraintEqualToConstant:24]]];
    logo.isAccessibilityElement = YES;
    logo.accessibilityLabel = @"Meet Hour";
    self.navigationItem.titleView = logo;
    self.navigationItem.backButtonTitle = self.pageTitle;

    MHSession *session = MHSession.shared;
    NSString *text = session.connecting ? @"Connecting…" : session.isConnected ? @"Connected" : @"Not connected";
    UIButtonConfiguration *config = [UIButtonConfiguration filledButtonConfiguration];
    config.cornerStyle = UIButtonConfigurationCornerStyleCapsule;
    config.baseBackgroundColor = session.isConnected ? [MHTheme softColorForTone:MHToneSuccess] : [UIColor colorWithWhite:1 alpha:0.2];
    config.baseForegroundColor = session.isConnected ? [MHTheme strongColorForTone:MHToneSuccess] : UIColor.whiteColor;
    config.title = text;
    config.contentInsets = NSDirectionalEdgeInsetsMake(4, 10, 4, 10);
    config.titleTextAttributesTransformer = ^NSDictionary<NSAttributedStringKey, id> *(NSDictionary<NSAttributedStringKey, id> *attributes) {
        NSMutableDictionary *copy = [attributes mutableCopy];
        copy[NSFontAttributeName] = [UIFont systemFontOfSize:12 weight:UIFontWeightSemibold];
        return copy;
    };
    MHWeakSelf;
    UIButton *badge = [UIButton buttonWithConfiguration:config primaryAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
        [weakSelf showSettings];
    }]];
    badge.accessibilityLabel = [NSString stringWithFormat:@"%@. Open Settings", text];
    self.navigationItem.rightBarButtonItem = [[UIBarButtonItem alloc] initWithCustomView:badge];
}

- (void)reload {
    [self clearAlerts];
    if (self.needsConnection && !MHSession.shared.isConnected) {
        [self clearContent];
        [self addContent:[self connectCard]];
        return;
    }
    [self refresh];
}

- (void)refresh {
}

- (UIView *)connectCard {
    MHSession *session = MHSession.shared;
    NSMutableArray *views = [NSMutableArray arrayWithObjects:MHTitle(@"Connect your account in Settings"),
                             MHHint(@"This page calls the Meet Hour API with an access token from your token backend (POST {backend}/token)."), nil];
    if (session.connecting) [views addObject:MHAlertView(MHToneInfo, @"Connecting…")];
    if (session.connectError) [views addObject:MHAlertView(MHToneDanger, session.connectError)];
    MHWeakSelf;
    [views addObject:MHButton(@"Open Settings", MHButtonStylePrimary, ^{ [weakSelf showSettings]; })];
    return MHCard(views);
}

- (void)clearContent {
    for (UIView *view in self.contentStack.arrangedSubviews) [view removeFromSuperview];
}

- (void)addContent:(UIView *)view {
    [self.contentStack addArrangedSubview:view];
}

#pragma mark - API panel

- (UIView *)apiPanel {
    MHWeakSelf;
    self.apiToggle = MHButton(@"API calls on this page", MHButtonStyleLink, ^{
        weakSelf.apiBody.hidden = !weakSelf.apiBody.hidden;
        [weakSelf updateApiPanel];
    });
    self.apiToggle.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
    UIButtonConfiguration *config = self.apiToggle.configuration;
    config.image = [UIImage systemImageNamed:@"chevron.left.forwardslash.chevron.right"];
    config.imagePadding = 8;
    self.apiToggle.configuration = config;
    self.apiBody = MHVStack(@[], 8);
    self.apiBody.hidden = YES;
    UIStackView *card = MHCard(@[self.apiToggle, self.apiBody]);
    card.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(8, 12, 8, 12);
    return card;
}

- (void)updateApiPanel {
    if (self.apiBody.hidden) return;
    for (UIView *view in self.apiBody.arrangedSubviews) [view removeFromSuperview];
    [self.apiBody addArrangedSubview:MHLabel(@"SDK methods", 13, UIFontWeightSemibold, MHTheme.muted)];
    UILabel *methods = MHLabel([self.sdkMethods componentsJoinedByString:@"\n"], 13, UIFontWeightRegular, MHTheme.text);
    methods.font = [UIFont monospacedSystemFontOfSize:12 weight:UIFontWeightRegular];
    [self.apiBody addArrangedSubview:methods];
    MHApiCall *last = [MHSession.shared lastCallOf:self.sdkMethods];
    if (!last) {
        [self.apiBody addArrangedSubview:MHHint(@"No call yet.")];
        return;
    }
    [self.apiBody addArrangedSubview:MHLabel([NSString stringWithFormat:@"Last call: %@", last.method], 13, UIFontWeightSemibold, MHTheme.muted)];
    [self.apiBody addArrangedSubview:MHHint(@"Request")];
    [self.apiBody addArrangedSubview:MHCodeBlock(MHPrettyJSON(last.request))];
    [self.apiBody addArrangedSubview:MHHint(last.error ? @"Error" : @"Response")];
    NSString *response = last.error ?: MHPrettyJSON(last.response);
    if (response.length > 6000) response = [[response substringToIndex:6000] stringByAppendingString:@"\n…"];
    [self.apiBody addArrangedSubview:MHCodeBlock(response)];
}

#pragma mark - Calls

- (void)run:(NSString *)method params:(NSDictionary *)params call:(MHSDKCall)call then:(void (^)(NSDictionary *))then {
    MHWeakSelf;
    [self run:method params:params call:call then:then failed:^(NSError *error) { [weakSelf showError:error]; }];
}

- (void)run:(NSString *)method params:(NSDictionary *)params call:(MHSDKCall)call
       then:(void (^)(NSDictionary *))then failed:(void (^)(NSError *))failed {
    MeetHourClient *client = MHSession.shared.client;
    if (!client) {
        failed([NSError errorWithDomain:MeetHourErrors.usageDomain code:1
                               userInfo:@{NSLocalizedDescriptionKey: @"Not connected. Connect your account in Settings."}]);
        return;
    }
    MHApiCall *record = [[MHApiCall alloc] init];
    record.method = method;
    record.request = [self loggable:params];
    MHWeakSelf;
    call(client, ^(NSDictionary *result, NSError *error) {
        record.response = result;
        record.error = error ? [NSString stringWithFormat:@"HTTP %ld: %@", (long)[MeetHourErrors statusOf:error], [MeetHourErrors messageOf:error]] : nil;
        [MHSession.shared record:record];
        [weakSelf updateApiPanel];
        if (error) failed(error); else then(result ?: @{});
    });
}

/// Uploads are shown by file name in the API panel.
- (NSDictionary *)loggable:(NSDictionary *)params {
    NSMutableDictionary *copy = [params mutableCopy];
    [params enumerateKeysAndObjectsUsingBlock:^(id key, id value, BOOL *stop) {
        if ([value isKindOfClass:MeetHourUpload.class]) {
            copy[key] = [NSString stringWithFormat:@"<file %@>", ((MeetHourUpload *)value).filename];
        }
    }];
    return copy;
}

#pragma mark - Alerts

- (BOOL)isPlanError:(NSError *)error {
    id code = error.userInfo[MeetHourErrors.apiCodeKey];
    if ([MHText(code, @"") isEqualToString:@"1181"]) return YES;
    NSString *message = [MeetHourErrors messageOf:error].lowercaseString;
    return [MeetHourErrors statusOf:error] > 0 && ([message containsString:@"plan"] || [message containsString:@"upgrade"]);
}

- (void)showError:(NSError *)error {
    NSString *message = [MeetHourErrors messageOf:error];
    if ([self isPlanError:error]) {
        UIView *alert = MHAlertView(MHToneWarning, message);
        UIButton *upgrade = MHSmallButton(@"Upgrade at meethour.io", MHButtonStyleLink, ^{
            [UIApplication.sharedApplication openURL:[NSURL URLWithString:@"https://portal.meethour.io"] options:@{} completionHandler:nil];
        });
        upgrade.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
        [(UIStackView *)alert addArrangedSubview:upgrade];
        [self.alertStack addArrangedSubview:alert];
    } else {
        [self.alertStack addArrangedSubview:MHAlertView(MHToneDanger, message)];
    }
}

- (void)showMessage:(NSString *)text tone:(MHTone)tone {
    [self.alertStack addArrangedSubview:MHAlertView(tone, text)];
}

- (void)clearAlerts {
    for (UIView *view in self.alertStack.arrangedSubviews) [view removeFromSuperview];
}

- (void)toast:(NSString *)text {
    UIAlertController *alert = [UIAlertController alertControllerWithTitle:nil message:text preferredStyle:UIAlertControllerStyleAlert];
    [self presentViewController:alert animated:YES completion:nil];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        [alert dismissViewControllerAnimated:YES completion:nil];
    });
}

- (void)confirm:(NSString *)title message:(NSString *)message action:(NSString *)action destructive:(BOOL)destructive then:(MHAction)then {
    UIAlertController *alert = [UIAlertController alertControllerWithTitle:title message:message preferredStyle:UIAlertControllerStyleAlert];
    [alert addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
    [alert addAction:[UIAlertAction actionWithTitle:action
                                              style:destructive ? UIAlertActionStyleDestructive : UIAlertActionStyleDefault
                                            handler:^(UIAlertAction *a) { then(); }]];
    [self presentViewController:alert animated:YES completion:nil];
}

- (void)copyText:(NSString *)text {
    UIPasteboard.generalPasteboard.string = text;
    [self toast:@"Copied."];
}

- (void)showSettings {
    [NSNotificationCenter.defaultCenter postNotificationName:MHShowSettingsNotification object:self];
}

@end

#pragma mark - Sheet

@interface MHSheetViewController ()
@property (nonatomic, strong) UIStackView *stack;
@property (nonatomic, copy) void (^onSave)(MHSheetViewController *);
@property (nonatomic, copy) NSString *saveTitle;
@end

@implementation MHSheetViewController

- (instancetype)initWithTitle:(NSString *)title saveTitle:(NSString *)saveTitle views:(NSArray<UIView *> *)views onSave:(void (^)(MHSheetViewController *))onSave {
    if ((self = [super initWithNibName:nil bundle:nil])) {
        self.title = title;
        _saveTitle = [saveTitle copy];
        _onSave = [onSave copy];
        _stack = MHVStack(views, 14);
    }
    return self;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = MHTheme.background;
    UIScrollView *scroll = [[UIScrollView alloc] init];
    scroll.keyboardDismissMode = UIScrollViewKeyboardDismissModeInteractive;
    scroll.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:scroll];
    UIStackView *card = MHCard(@[self.stack]);
    card.translatesAutoresizingMaskIntoConstraints = NO;
    [scroll addSubview:card];
    [NSLayoutConstraint activateConstraints:@[
        [scroll.topAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.topAnchor],
        [scroll.bottomAnchor constraintEqualToAnchor:self.view.keyboardLayoutGuide.topAnchor],
        [scroll.leadingAnchor constraintEqualToAnchor:self.view.leadingAnchor],
        [scroll.trailingAnchor constraintEqualToAnchor:self.view.trailingAnchor],
        [card.topAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.topAnchor constant:16],
        [card.bottomAnchor constraintEqualToAnchor:scroll.contentLayoutGuide.bottomAnchor constant:-24],
        [card.leadingAnchor constraintEqualToAnchor:scroll.frameLayoutGuide.leadingAnchor constant:16],
        [card.trailingAnchor constraintEqualToAnchor:scroll.frameLayoutGuide.trailingAnchor constant:-16],
    ]];
    MHWeakSelf;
    self.navigationItem.leftBarButtonItem = [[UIBarButtonItem alloc] initWithTitle:self.onSave ? @"Cancel" : @"Close" style:UIBarButtonItemStylePlain target:self action:@selector(close)];
    if (self.onSave) {
        self.navigationItem.rightBarButtonItem = [[UIBarButtonItem alloc] initWithPrimaryAction:[UIAction actionWithTitle:self.saveTitle ?: @"Save" image:nil identifier:nil handler:^(__kindof UIAction *a) {
            [weakSelf.view endEditing:YES];
            weakSelf.onSave(weakSelf);
        }]];
    }
}

- (void)presentFrom:(UIViewController *)presenter {
    UINavigationController *navigation = [[UINavigationController alloc] initWithRootViewController:self];
    MHStyleNavigationBar(navigation);
    [presenter presentViewController:navigation animated:YES completion:nil];
}

- (void)close {
    [self dismissViewControllerAnimated:YES completion:nil];
}

@end

#pragma mark - Choice list

@interface MHChoiceViewController () <UISearchResultsUpdating>
@property (nonatomic, copy) NSArray<NSString *> *items;
@property (nonatomic, strong) NSMutableIndexSet *selected;
@property (nonatomic) BOOL multiple;
@property (nonatomic, copy) void (^completion)(NSIndexSet *);
@property (nonatomic, copy) NSArray<NSNumber *> *visible;
@end

@implementation MHChoiceViewController

- (instancetype)initWithTitle:(NSString *)title items:(NSArray<NSString *> *)items selected:(NSIndexSet *)selected
                     multiple:(BOOL)multiple completion:(void (^)(NSIndexSet *))completion {
    if ((self = [super initWithStyle:UITableViewStyleInsetGrouped])) {
        self.title = title;
        _items = [items copy];
        _selected = [selected mutableCopy];
        _multiple = multiple;
        _completion = [completion copy];
        [self filter:@""];
    }
    return self;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    [self.tableView registerClass:UITableViewCell.class forCellReuseIdentifier:@"cell"];
    self.tableView.tintColor = MHTheme.primary;
    UISearchController *search = [[UISearchController alloc] initWithSearchResultsController:nil];
    search.searchResultsUpdater = self;
    search.obscuresBackgroundDuringPresentation = NO;
    search.searchBar.searchTextField.backgroundColor = UIColor.whiteColor;
    self.navigationItem.searchController = search;
    self.navigationItem.hidesSearchBarWhenScrolling = NO;
    self.navigationItem.leftBarButtonItem = [[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemCancel target:self action:@selector(cancel)];
    if (self.multiple) {
        self.navigationItem.rightBarButtonItem = [[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemDone target:self action:@selector(done)];
    }
}

- (void)presentFrom:(UIViewController *)presenter {
    UINavigationController *navigation = [[UINavigationController alloc] initWithRootViewController:self];
    MHStyleNavigationBar(navigation);
    [presenter presentViewController:navigation animated:YES completion:nil];
}

- (void)filter:(NSString *)text {
    NSMutableArray *visible = [NSMutableArray array];
    [self.items enumerateObjectsUsingBlock:^(NSString *item, NSUInteger index, BOOL *stop) {
        if (text.length == 0 || [item rangeOfString:text options:NSCaseInsensitiveSearch].location != NSNotFound) [visible addObject:@(index)];
    }];
    self.visible = visible;
}

- (void)updateSearchResultsForSearchController:(UISearchController *)searchController {
    [self filter:searchController.searchBar.text ?: @""];
    [self.tableView reloadData];
}

- (NSInteger)tableView:(UITableView *)tableView numberOfRowsInSection:(NSInteger)section {
    return self.visible.count;
}

- (UITableViewCell *)tableView:(UITableView *)tableView cellForRowAtIndexPath:(NSIndexPath *)indexPath {
    UITableViewCell *cell = [tableView dequeueReusableCellWithIdentifier:@"cell" forIndexPath:indexPath];
    NSUInteger index = self.visible[indexPath.row].unsignedIntegerValue;
    cell.textLabel.text = self.items[index];
    cell.textLabel.numberOfLines = 0;
    cell.accessoryType = [self.selected containsIndex:index] ? UITableViewCellAccessoryCheckmark : UITableViewCellAccessoryNone;
    return cell;
}

- (void)tableView:(UITableView *)tableView didSelectRowAtIndexPath:(NSIndexPath *)indexPath {
    NSUInteger index = self.visible[indexPath.row].unsignedIntegerValue;
    if (!self.multiple) {
        [self.selected removeAllIndexes];
        [self.selected addIndex:index];
        [self done];
        return;
    }
    if ([self.selected containsIndex:index]) [self.selected removeIndex:index]; else [self.selected addIndex:index];
    [tableView reloadRowsAtIndexPaths:@[indexPath] withRowAnimation:UITableViewRowAnimationNone];
}

- (void)cancel {
    [self dismissViewControllerAnimated:YES completion:nil];
}

- (void)done {
    NSIndexSet *selected = [self.selected copy];
    void (^completion)(NSIndexSet *) = self.completion;
    [self dismissViewControllerAnimated:YES completion:^{ completion(selected); }];
}

@end
