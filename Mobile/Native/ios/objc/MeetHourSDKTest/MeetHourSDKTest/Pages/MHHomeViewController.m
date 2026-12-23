//
//  MHHomeViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHPages.h"

@implementation MHHomeViewController

- (instancetype)init {
    self = [super initWithTitle:@"Welcome" subtitle:@"Connect your Meet Hour developer account, then schedule your first meeting." icon:@"house"
                        methods:@[@"account.getDashboard", @"meetings.upcomingMeetings", @"account.getUserDetails"]];
    self.needsConnection = NO;
    return self;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(sessionStatusChanged) name:MHSessionDidChangeNotification object:nil];
}

- (void)sessionStatusChanged {
    if (!MHSession.shared.isConnected) [self refresh];
}

- (void)refresh {
    [self clearContent];
    MHSession *session = MHSession.shared;
    MHWeakSelf;
    if (!session.isConnected) {
        NSMutableArray *views = [NSMutableArray arrayWithObjects:MHTitle(@"Get started"),
            MHHint(@"1. Start a token backend (the Node.js example's /api).\n2. Enter its URL in Settings and connect.\n3. Schedule a meeting and join it."), nil];
        if (session.connecting) [views addObject:MHAlertView(MHToneInfo, @"Connecting…")];
        if (session.connectError) [views addObject:MHAlertView(MHToneDanger, session.connectError)];
        [views addObject:MHButton(@"Open Settings", MHButtonStylePrimary, ^{ [weakSelf showSettings]; })];
        [views addObject:MHButton(@"Join as a guest", MHButtonStyleSecondary, ^{
            weakSelf.tabBarController.selectedIndex = 3;
        })];
        [self addContent:MHCard(views)];
        return;
    }
    if (session.userEmail.length) {
        [self showMessage:[NSString stringWithFormat:@"Connected as %@", session.userEmail] tone:MHToneSuccess];
    }

    UIStackView *nextCard = MHCard(@[MHLabel(@"Loading your next meeting…", 15, UIFontWeightRegular, UIColor.whiteColor)]);
    nextCard.backgroundColor = MHTheme.primary;
    nextCard.layer.borderWidth = 0;
    [self addContent:nextCard];
    [self addContent:[self quickActions]];
    UIStackView *stats = MHHStack(@[MHStatTile(@"Upcoming", @"…"), MHStatTile(@"Contacts", @"…"), MHStatTile(@"Recordings", @"…")], 10);
    stats.distribution = UIStackViewDistributionFillEqually;
    stats.alignment = UIStackViewAlignmentFill;
    [self addContent:stats];

    NSDictionary *params = @{@"limit": @5, @"page": @1};
    [self run:@"meetings.upcomingMeetings" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.meetings upcomingMeetings:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf fillNextMeeting:nextCard meeting:MHList(result, @[@"meetings"]).firstObject];
    }];
    [self run:@"account.getDashboard" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.account getDashboard:@{} completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *summary = MHObject(result, @[@"summary_report"]);
        NSArray *keys = @[@"total_upcoming_meeting", @"total_user_contacts", @"total_user_recordings"];
        NSArray *labels = @[@"Upcoming", @"Contacts", @"Recordings"];
        for (UIView *tile in [stats.arrangedSubviews copy]) [tile removeFromSuperview];
        for (NSUInteger i = 0; i < keys.count; i++) {
            [stats addArrangedSubview:MHStatTile(labels[i], MHText(summary[keys[i]], @"0"))];
        }
    } failed:^(NSError *error) {
        // The dashboard reads billing data and can fail where Stripe isn't set up; the stats just stay empty.
        for (UIView *tile in stats.arrangedSubviews) tile.alpha = 0.5;
    }];
}

- (void)fillNextMeeting:(UIStackView *)card meeting:(NSDictionary *)meeting {
    for (UIView *view in [card.arrangedSubviews copy]) [view removeFromSuperview];
    MHWeakSelf;
    UIColor *soft = [UIColor colorWithWhite:1 alpha:0.8];
    [card addArrangedSubview:MHLabel(@"NEXT MEETING", 12, UIFontWeightSemibold, soft)];
    if (!meeting) {
        [card addArrangedSubview:MHLabel(@"Nothing scheduled", 20, UIFontWeightBold, UIColor.whiteColor)];
        UIButton *schedule = MHButton(@"Schedule a meeting", MHButtonStyleSecondary, ^{ weakSelf.tabBarController.selectedIndex = 2; });
        [card addArrangedSubview:schedule];
        return;
    }
    NSString *meetingId = MHText(meeting[@"meeting_id"], @"");
    [card addArrangedSubview:MHLabel(MHText(meeting[@"topic"], @"Untitled meeting"), 20, UIFontWeightBold, UIColor.whiteColor)];
    [card addArrangedSubview:MHLabel([NSString stringWithFormat:@"%@ · %@", MHFormatWhen(MHFirst(meeting, @[@"meeting_at", @"start_time"])), MHFormatDuration(meeting[@"duration"])],
                                     14, UIFontWeightRegular, soft)];
    UIButton *join = MHButton(@"Join now", MHButtonStyleSecondary, ^{
        [MHSession.shared requestJoin:[MHJoinRequest requestWithMeetingId:meetingId jwt:nil pcode:nil label:nil]];
    });
    UIButton *all = MHButton(@"All meetings", MHButtonStyleLink, ^{ weakSelf.tabBarController.selectedIndex = 1; });
    UIButtonConfiguration *config = all.configuration;
    config.baseForegroundColor = UIColor.whiteColor;
    all.configuration = config;
    UIStackView *row = MHHStack(@[join, all], 10);
    row.distribution = UIStackViewDistributionFillEqually;
    [card addArrangedSubview:row];
}

- (UIView *)quickActions {
    MHWeakSelf;
    UIButton * (^tile)(NSString *, NSString *, MHAction) = ^UIButton *(NSString *title, NSString *symbol, MHAction action) {
        UIButtonConfiguration *config = [UIButtonConfiguration plainButtonConfiguration];
        config.title = title;
        config.image = [UIImage systemImageNamed:symbol];
        config.imagePlacement = NSDirectionalRectEdgeLeading;
        config.imagePadding = 8;
        config.titleLineBreakMode = NSLineBreakByTruncatingTail;
        config.contentInsets = NSDirectionalEdgeInsetsMake(12, 12, 12, 12);
        config.baseForegroundColor = MHTheme.primary;
        config.background.backgroundColor = MHTheme.primarySoft;
        config.background.cornerRadius = 12;
        UIButton *button = [UIButton buttonWithConfiguration:config primaryAction:[UIAction actionWithHandler:^(__kindof UIAction *a) { action(); }]];
        button.contentHorizontalAlignment = UIControlContentHorizontalAlignmentLeading;
        return button;
    };
    // Two by two, so the labels fit on a phone.
    UIStackView *top = MHHStack(@[
        tile(@"Schedule", @"plus.circle", ^{ weakSelf.tabBarController.selectedIndex = 2; }),
        tile(@"Join", @"video", ^{ weakSelf.tabBarController.selectedIndex = 3; }),
    ], 10);
    UIStackView *bottom = MHHStack(@[
        tile(@"Contacts", @"person.2", ^{ [weakSelf.navigationController pushViewController:[[MHContactsViewController alloc] init] animated:YES]; }),
        tile(@"Webinars", @"person.3.sequence", ^{ [weakSelf.navigationController pushViewController:[[MHWebinarsViewController alloc] init] animated:YES]; }),
    ], 10);
    top.distribution = UIStackViewDistributionFillEqually;
    bottom.distribution = UIStackViewDistributionFillEqually;
    return MHCard(@[MHTitle(@"Quick actions"), top, bottom]);
}

@end
