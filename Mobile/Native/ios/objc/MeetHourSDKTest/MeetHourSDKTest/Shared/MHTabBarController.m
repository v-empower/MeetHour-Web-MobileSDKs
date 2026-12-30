//
//  MHTabBarController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHTabBarController.h"
#import "MHPages.h"
#import "ViewController.h"

@interface MHTabBarController ()
@property (nonatomic, strong) ViewController *joinController;
@property (nonatomic, strong) UINavigationController *moreNavigation;
@end

@implementation MHTabBarController

- (instancetype)init {
    if ((self = [super initWithNibName:nil bundle:nil])) {
        self.tabBar.tintColor = MHTheme.primary;
        UITabBarAppearance *appearance = [[UITabBarAppearance alloc] init];
        [appearance configureWithOpaqueBackground];
        appearance.backgroundColor = UIColor.whiteColor;
        self.tabBar.standardAppearance = appearance;
        self.tabBar.scrollEdgeAppearance = appearance;

        // The Join screen is the storyboard's scene: it presents the conference with its segue.
        self.joinController = (ViewController *)[[UIStoryboard storyboardWithName:@"Main" bundle:nil] instantiateInitialViewController];
        self.joinController.tabBarItem = [[UITabBarItem alloc] initWithTitle:@"Join" image:[UIImage systemImageNamed:@"video"] tag:3];
        self.moreNavigation = [self navigationWith:[[MHMoreViewController alloc] init] title:@"More" symbol:@"ellipsis.circle"];
        self.viewControllers = @[
            [self navigationWith:[[MHHomeViewController alloc] init] title:@"Home" symbol:@"house"],
            [self navigationWith:[[MHMeetingsViewController alloc] init] title:@"Meetings" symbol:@"calendar"],
            [self navigationWith:[[MHScheduleViewController alloc] init] title:@"Schedule" symbol:@"plus.circle"],
            self.joinController,
            self.moreNavigation,
        ];
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(joinRequested:) name:MHJoinRequestedNotification object:nil];
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(showSettings) name:MHShowSettingsNotification object:nil];
    }
    return self;
}

- (void)dealloc {
    [NSNotificationCenter.defaultCenter removeObserver:self];
}

- (UINavigationController *)navigationWith:(UIViewController *)root title:(NSString *)title symbol:(NSString *)symbol {
    UINavigationController *navigation = [[UINavigationController alloc] initWithRootViewController:root];
    MHStyleNavigationBar(navigation);
    navigation.tabBarItem = [[UITabBarItem alloc] initWithTitle:title image:[UIImage systemImageNamed:symbol] tag:0];
    return navigation;
}

- (UIStatusBarStyle)preferredStatusBarStyle {
    return UIStatusBarStyleLightContent;
}

- (void)joinRequested:(NSNotification *)note {
    MHJoinRequest *request = note.userInfo[@"request"];
    [self.presentedViewController dismissViewControllerAnimated:NO completion:nil];
    self.selectedViewController = self.joinController;
    [self.joinController loadViewIfNeeded];
    [self.joinController joinMeeting:request.meetingId jwt:request.jwt pcode:request.pcode label:request.label];
}

- (void)showSettings {
    [self.presentedViewController dismissViewControllerAnimated:NO completion:nil];
    self.selectedViewController = self.moreNavigation;
    [self.moreNavigation popToRootViewControllerAnimated:NO];
    [self.moreNavigation pushViewController:[[MHSettingsViewController alloc] init] animated:YES];
}

@end
