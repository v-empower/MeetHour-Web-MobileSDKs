//
//  MHHostsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHPages.h"

/// Host permission keys and labels, as the web examples list them.
static NSArray<NSArray<NSString *> *> *MHHostPermissions(void) {
    return @[@[@"create_contact", @"Create contacts"], @[@"get_own_contacts", @"See own contacts"], @[@"get_all_contacts", @"See all contacts"],
             @[@"get_own_recordings", @"See own recordings"], @[@"get_all_recordings", @"See all recordings"],
             @[@"get_own_analytics", @"See own analytics"], @[@"get_all_analytics", @"See all analytics"],
             @[@"get_own_invoice", @"See own invoices"], @[@"get_all_invoices", @"See all invoices"],
             @[@"config_settings", @"Conference settings"], @[@"ui_settings", @"UI settings"], @[@"theme_settings", @"Theme settings"],
             @[@"developer_settings", @"Developer settings"]];
}

@interface MHHostsViewController ()
@property (nonatomic, copy) NSArray<NSDictionary *> *hosts;
@property (nonatomic, copy) NSArray<NSDictionary *> *contacts;
@property (nonatomic, copy) NSString *subscriptionId;
@property (nonatomic, strong) UIStackView *hostsCard;
@property (nonatomic, strong) UIStackView *addCard;
@end

@implementation MHHostsViewController

- (instancetype)init {
    self = [super initWithTitle:@"Hosts" subtitle:@"Licensed hosts on your subscription and what they may do." icon:@"person.badge.key"
                        methods:@[@"hosts.listHosts", @"hosts.addHost", @"hosts.editHost", @"hosts.deleteHost", @"hosts.listHostPermissions",
                                  @"hosts.getHostPermissions", @"hosts.saveHostPermissions", @"contacts.listContacts", @"subscriptions.mySubscription"]];
    _hosts = @[];
    _contacts = @[];
    _subscriptionId = @"";
    return self;
}

- (void)refresh {
    [self clearContent];
    self.hostsCard = MHCard(@[MHTitle(@"Hosts"), MHEmpty(@"Loading…")]);
    self.addCard = MHCard(@[]);
    [self addContent:self.hostsCard];
    [self addContent:self.addCard];
    MHWeakSelf;
    [self run:@"hosts.listHosts" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.hosts listHosts:@{} completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.hosts = MHList(result, @[@"hosts"]);
        [weakSelf renderHosts];
    }];
    NSDictionary *contactParams = @{@"limit": @100, @"page": @1, @"exclude_hosts": @1};
    [self run:@"contacts.listContacts" params:contactParams call:^(MeetHourClient *c, MHResultBlock done) {
        [c.contacts listContacts:contactParams completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.contacts = MHList(result, @[@"contacts"]);
        [weakSelf renderAdd];
    }];
    [self run:@"subscriptions.mySubscription" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.subscriptions mySubscription:@{} completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.subscriptionId = MHText(MHFirst(MHObject(result, @[@"subscription"]), @[@"subscription_id", @"id"]), @"");
        [weakSelf renderAdd];
    } failed:^(NSError *error) {
        // Without the subscription the ID can still be typed in.
        [weakSelf renderAdd];
    }];
}

- (void)renderHosts {
    for (UIView *view in [self.hostsCard.arrangedSubviews copy]) [view removeFromSuperview];
    [self.hostsCard addArrangedSubview:MHTitle(@"Hosts")];
    if (self.hosts.count == 0) [self.hostsCard addArrangedSubview:MHEmpty(@"No hosts yet. Hosts are contacts with a licence on your subscription.")];
    MHWeakSelf;
    for (NSDictionary *host in self.hosts) {
        id hostId = MHFirst(host, @[@"host_id", @"id"]) ?: @0;
        UIStackView *texts = MHVStack(@[MHLabel(MHPersonName(host), 15, UIFontWeightSemibold, MHTheme.text), MHHint(MHText(host[@"email"], @""))], 2);
        [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
        [self.hostsCard addArrangedSubview:MHDivider()];
        [self.hostsCard addArrangedSubview:MHHStack(@[texts,
            MHSmallButton(@"Permissions", MHButtonStyleSecondary, ^{ [weakSelf permissionsFor:host hostId:hostId]; }),
            MHSmallButton(@"Remove", MHButtonStyleDanger, ^{ [weakSelf removeHost:host hostId:hostId]; })], 8)];
    }
}

- (void)renderAdd {
    for (UIView *view in [self.addCard.arrangedSubviews copy]) [view removeFromSuperview];
    [self.addCard addArrangedSubview:MHTitle(@"Add host")];
    if (self.contacts.count == 0) {
        [self.addCard addArrangedSubview:MHHint(@"Every contact is already a host, or you have no contacts yet.")];
        return;
    }
    MHWeakSelf;
    NSMutableArray *names = [NSMutableArray array];
    for (NSDictionary *contact in self.contacts) [names addObject:[NSString stringWithFormat:@"%@ · %@", MHPersonName(contact), MHText(contact[@"email"], @"")]];
    __block NSInteger chosen = 0;
    UITextField *subscription = MHField(@"Subscription ID", self.subscriptionId);
    subscription.keyboardType = UIKeyboardTypeNumberPad;
    [self.addCard addArrangedSubview:MHLabeled(@"Contact", MHMenuButton(names, 0, ^(NSInteger index) { chosen = index; }))];
    [self.addCard addArrangedSubview:MHLabeled(@"Subscription ID", subscription)];
    [self.addCard addArrangedSubview:MHButton(@"Add host", MHButtonStylePrimary, ^{
        NSString *sub = subscription.text ?: @"";
        NSDictionary *params = @{@"subscription_id": MHInt(sub, 0) ? @(MHInt(sub, 0)) : sub, @"usercontact_id": weakSelf.contacts[chosen][@"id"] ?: @0};
        [weakSelf run:@"hosts.addHost" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.hosts addHost:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Host added."];
            [weakSelf refresh];
        }];
    })];
}

- (void)removeHost:(NSDictionary *)host hostId:(id)hostId {
    MHWeakSelf;
    [self confirm:[NSString stringWithFormat:@"Remove %@ as a host?", MHPersonName(host)] message:@"Their licence is freed; they stay a contact."
           action:@"Remove" destructive:YES then:^{
        NSDictionary *params = @{@"host_id": hostId};
        [weakSelf run:@"hosts.deleteHost" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.hosts deleteHost:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Host removed."];
            [weakSelf refresh];
        }];
    }];
}

/// The permission checklist of one host (listHostPermissions names them, getHostPermissions says which are on).
- (void)permissionsFor:(NSDictionary *)host hostId:(id)hostId {
    MHWeakSelf;
    [self run:@"hosts.listHostPermissions" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.hosts listHostPermissions:@{} completion:done];
    } then:^(NSDictionary *r) {} failed:^(NSError *e) {}];
    NSDictionary *params = @{@"host_id": hostId};
    [self run:@"hosts.getHostPermissions" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.hosts getHostPermissions:params completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *granted = MHObject(result, @[@"permissions", @"host_permissions"]);
        NSMutableDictionary *body = [@{@"host_id": hostId} mutableCopy];
        NSMutableArray *views = [NSMutableArray arrayWithObject:MHHint([NSString stringWithFormat:@"What %@ may do.", MHPersonName(host)])];
        for (NSArray<NSString *> *permission in MHHostPermissions()) {
            NSString *key = permission[0];
            body[key] = @(MHBool(granted[key]) ? 1 : 0);
            [views addObject:MHSwitchRow(permission[1], MHBool(granted[key]), ^(BOOL on) { body[key] = @(on ? 1 : 0); }, NULL)];
        }
        MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:@"Permissions" saveTitle:@"Save" views:views onSave:^(MHSheetViewController *s) {
            [s close];
            [weakSelf run:@"hosts.saveHostPermissions" params:body call:^(MeetHourClient *c, MHResultBlock done) {
                [c.hosts saveHostPermissions:body completion:done];
            } then:^(NSDictionary *r) { [weakSelf toast:@"Permissions saved."]; }];
        }];
        [sheet presentFrom:weakSelf];
    }];
}

@end
