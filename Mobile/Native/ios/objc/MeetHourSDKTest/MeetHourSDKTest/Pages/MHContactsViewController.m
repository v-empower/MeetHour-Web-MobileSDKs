//
//  MHContactsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Contacts (search, add, edit, delete, add to a group) and Groups (add, rename, members, CSV import, delete).

#import "MHPages.h"

@interface MHContactsViewController ()
@property (nonatomic) NSInteger tab;
@property (nonatomic) NSInteger page;
@property (nonatomic) NSInteger totalPages;
@property (nonatomic, copy) NSString *search;
@property (nonatomic, copy) NSArray<NSDictionary *> *contacts;
@property (nonatomic, copy) NSArray<NSDictionary *> *groups;
@property (nonatomic, strong) NSMutableSet *selected;
@property (nonatomic, strong) UIStackView *body;
@property (nonatomic) BOOL contactsReady;
@end

@implementation MHContactsViewController

- (instancetype)init {
    self = [super initWithTitle:@"Contacts" subtitle:@"People you can invite to meetings." icon:@"person.2"
                        methods:@[@"contacts.listContacts", @"contacts.searchContacts", @"contacts.addContact", @"contacts.editContact", @"contacts.deleteContact",
                                  @"contacts.listGroups", @"contacts.addGroup", @"contacts.editGroup", @"contacts.deleteGroup", @"contacts.listGroupContacts",
                                  @"contacts.addContactsToGroup", @"contacts.removeContactsFromGroup", @"contacts.importGroupContacts"]];
    _page = 1;
    _search = @"";
    _contacts = @[];
    _groups = @[];
    _selected = [NSMutableSet set];
    return self;
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    [self addContent:MHSegmented(@[@"Contacts", @"Groups"], self.tab, ^(NSInteger index) {
        weakSelf.tab = index;
        [weakSelf load];
    })];
    self.body = MHVStack(@[], 16);
    [self addContent:self.body];
    [self load];
}

- (void)setBodyViews:(NSArray<UIView *> *)views {
    for (UIView *view in [self.body.arrangedSubviews copy]) [view removeFromSuperview];
    for (UIView *view in views) [self.body addArrangedSubview:view];
}

- (void)load {
    [self clearAlerts];
    self.contactsReady = NO;
    [self setBodyViews:@[MHCard(@[MHEmpty(@"Loading…")])]];
    MHWeakSelf;
    [self run:@"contacts.listGroups" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.contacts listGroups:@{} completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.groups = MHList(result, @[@"groups", @"contact_groups"]);
        if (weakSelf.tab == 1) [weakSelf renderGroups]; else if (weakSelf.contactsReady) [weakSelf renderContacts];
    }];
    if (self.tab == 1) return;
    if (self.search.length) {
        NSDictionary *params = @{@"search_string": self.search};
        [self run:@"contacts.searchContacts" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts searchContacts:params completion:done];
        } then:^(NSDictionary *result) {
            weakSelf.contacts = MHList(result, @[@"usercontacts", @"contacts"]);
            weakSelf.totalPages = 1;
            weakSelf.contactsReady = YES;
            [weakSelf renderContacts];
        }];
    } else {
        NSDictionary *params = @{@"limit": @20, @"page": @(self.page), @"exclude_hosts": @0};
        [self run:@"contacts.listContacts" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts listContacts:params completion:done];
        } then:^(NSDictionary *result) {
            weakSelf.contacts = MHList(result, @[@"contacts", @"usercontacts"]);
            weakSelf.totalPages = MAX(1, MHInt(result[@"total_pages"], 1));
            weakSelf.contactsReady = YES;
            [weakSelf renderContacts];
        }];
    }
}

#pragma mark - Contacts

- (void)runSearch:(NSString *)text {
    self.search = [text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
    self.page = 1;
    [self load];
}

- (void)renderContacts {
    if (self.tab != 0) return;
    MHWeakSelf;
    UITextField *searchField = MHField(@"Search by name or e-mail", self.search);
    searchField.returnKeyType = UIReturnKeySearch;
    [searchField addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
        [weakSelf runSearch:searchField.text ?: @""];
    }] forControlEvents:UIControlEventEditingDidEndOnExit];
    UIStackView *toolbar = MHHStack(@[searchField, MHSmallButton(@"Search", MHButtonStyleSecondary, ^{
        [weakSelf runSearch:searchField.text ?: @""];
    })], 8);

    NSMutableArray *rows = [NSMutableArray arrayWithObjects:toolbar, MHButton(@"Add contact", MHButtonStylePrimary, ^{ [weakSelf editContact:nil]; }), nil];
    if (self.contacts.count == 0) {
        [rows addObject:MHEmpty(self.search.length ? [NSString stringWithFormat:@"No contact matches \"%@\".", self.search] : @"No contacts yet. Add people you invite often.")];
    }
    for (NSDictionary *contact in self.contacts) {
        id contactId = contact[@"id"] ?: @0;
        [rows addObject:MHDivider()];
        UIButton *check = [UIButton buttonWithType:UIButtonTypeSystem];
        check.tintColor = MHTheme.primary;
        [check setImage:[UIImage systemImageNamed:[self.selected containsObject:contactId] ? @"checkmark.square.fill" : @"square"] forState:UIControlStateNormal];
        check.accessibilityLabel = [NSString stringWithFormat:@"Select %@", MHPersonName(contact)];
        [check addAction:[UIAction actionWithHandler:^(__kindof UIAction *a) {
            if ([weakSelf.selected containsObject:contactId]) [weakSelf.selected removeObject:contactId]; else [weakSelf.selected addObject:contactId];
            [(UIButton *)a.sender setImage:[UIImage systemImageNamed:[weakSelf.selected containsObject:contactId] ? @"checkmark.square.fill" : @"square"] forState:UIControlStateNormal];
        }] forControlEvents:UIControlEventTouchUpInside];
        NSString *phone = MHText(contact[@"phone"], @"");
        NSString *detail = phone.length ? [NSString stringWithFormat:@"%@ · %@", MHText(contact[@"email"], @""), phone] : MHText(contact[@"email"], @"");
        UIStackView *texts = MHVStack(@[MHLabel(MHPersonName(contact), 15, UIFontWeightSemibold, MHTheme.text), MHHint(detail)], 2);
        [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
        [rows addObject:MHHStack(@[check, texts, MHSmallButton(@"Edit", MHButtonStyleSecondary, ^{ [weakSelf editContact:contact]; }),
                                   MHSmallButton(@"Delete", MHButtonStyleDanger, ^{ [weakSelf deleteContact:contact]; })], 8)];
    }
    if (self.contacts.count && self.groups.count) {
        NSMutableArray *names = [NSMutableArray array];
        for (NSDictionary *group in self.groups) [names addObject:MHText(group[@"name"], @"Group")];
        __block NSInteger chosen = 0;
        [rows addObject:MHDivider()];
        [rows addObject:MHLabeled(@"Add selected to group", MHMenuButton(names, 0, ^(NSInteger index) { chosen = index; }))];
        [rows addObject:MHButton(@"Add to group", MHButtonStyleSecondary, ^{ [weakSelf addSelectedToGroup:weakSelf.groups[chosen]]; })];
    }
    if (!self.search.length && self.totalPages > 1) {
        UIStackView *pager = MHHStack(@[
            MHSmallButton(@"Previous", MHButtonStyleSecondary, ^{ if (weakSelf.page > 1) { weakSelf.page -= 1; [weakSelf load]; } }),
            MHHint([NSString stringWithFormat:@"Page %ld of %ld", (long)self.page, (long)self.totalPages]),
            MHSmallButton(@"Next", MHButtonStyleSecondary, ^{ if (weakSelf.page < weakSelf.totalPages) { weakSelf.page += 1; [weakSelf load]; } }),
        ], 10);
        pager.distribution = UIStackViewDistributionEqualCentering;
        [rows addObject:pager];
    }
    [self setBodyViews:@[MHCard(rows)]];
}

- (void)editContact:(nullable NSDictionary *)contact {
    MHWeakSelf;
    UITextField *first = MHField(@"First name", MHText(MHFirst(contact, @[@"firstname", @"first_name"]), @""));
    UITextField *last = MHField(@"Last name", MHText(MHFirst(contact, @[@"lastname", @"last_name"]), @""));
    UITextField *email = MHField(@"E-mail", MHText(contact[@"email"], @""));
    email.keyboardType = UIKeyboardTypeEmailAddress;
    UITextField *phone = MHField(@"Phone", MHText(contact[@"phone"], @""));
    phone.keyboardType = UIKeyboardTypePhonePad;
    first.autocapitalizationType = UITextAutocapitalizationTypeWords;
    last.autocapitalizationType = UITextAutocapitalizationTypeWords;
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:contact ? @"Edit contact" : @"Add contact" saveTitle:@"Save"
        views:@[MHLabeled(@"First name", first), MHLabeled(@"Last name", last), MHLabeled(@"E-mail", email), MHLabeled(@"Phone", phone)]
        onSave:^(MHSheetViewController *s) {
            NSMutableDictionary *params = [@{@"firstname": first.text ?: @"", @"lastname": last.text ?: @"", @"email": email.text ?: @"", @"phone": phone.text ?: @""} mutableCopy];
            if (contact) params[@"contact_id"] = contact[@"id"] ?: @0; else params[@"is_show_portal"] = @1;
            [s close];
            [weakSelf run:contact ? @"contacts.editContact" : @"contacts.addContact" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                if (contact) [c.contacts editContact:params completion:done]; else [c.contacts addContact:params completion:done];
            } then:^(NSDictionary *result) {
                [weakSelf toast:contact ? @"Contact saved." : @"Contact added."];
                [weakSelf load];
            }];
        }];
    [sheet presentFrom:self];
}

- (void)deleteContact:(NSDictionary *)contact {
    MHWeakSelf;
    [self confirm:[NSString stringWithFormat:@"Delete %@?", MHPersonName(contact)] message:@"The contact is removed from your account and its groups."
           action:@"Delete" destructive:YES then:^{
        NSDictionary *params = @{@"contact_id": contact[@"id"] ?: @0};
        [weakSelf run:@"contacts.deleteContact" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts deleteContact:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Contact deleted."];
            [weakSelf load];
        }];
    }];
}

- (void)addSelectedToGroup:(NSDictionary *)group {
    if (self.selected.count == 0) {
        [self showMessage:@"Select at least one contact." tone:MHToneDanger];
        return;
    }
    MHWeakSelf;
    NSDictionary *params = @{@"group_id": group[@"id"] ?: @0, @"contact_id": self.selected.allObjects};
    [self run:@"contacts.addContactsToGroup" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.contacts addContactsToGroup:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf toast:[NSString stringWithFormat:@"%lu contact(s) added to %@.", (unsigned long)weakSelf.selected.count, MHText(group[@"name"], @"the group")]];
        [weakSelf.selected removeAllObjects];
        [weakSelf renderContacts];
    }];
}

#pragma mark - Groups

- (void)renderGroups {
    MHWeakSelf;
    NSMutableArray *rows = [NSMutableArray arrayWithObject:MHTitle(@"Groups")];
    if (self.groups.count == 0) [rows addObject:MHEmpty(@"No groups yet. Groups let you invite several people at once.")];
    for (NSDictionary *group in self.groups) {
        [rows addObject:MHDivider()];
        NSString *count = [NSString stringWithFormat:@"%@ contact(s)", MHText(MHFirst(group, @[@"contacts_count", @"total_contacts"]), @"—")];
        UIStackView *texts = MHVStack(@[MHLabel(MHText(group[@"name"], @"Group"), 15, UIFontWeightSemibold, MHTheme.text),
                                        MHHint(MHText(group[@"description"], count))], 2);
        [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
        [rows addObject:MHHStack(@[texts, MHSmallButton(@"Open", MHButtonStyleSecondary, ^{ [weakSelf openGroup:group]; }),
                                   MHSmallButton(@"Delete", MHButtonStyleDanger, ^{ [weakSelf deleteGroup:group]; })], 8)];
    }
    UITextField *name = MHField(@"Name", nil);
    UITextField *description = MHField(@"Description", nil);
    UIStackView *add = MHCard(@[MHTitle(@"Add group"), MHLabeled(@"Name", name), MHLabeled(@"Description", description),
        MHButton(@"Add group", MHButtonStylePrimary, ^{
            NSDictionary *params = @{@"name": name.text ?: @"", @"description": description.text ?: @""};
            [weakSelf run:@"contacts.addGroup" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                [c.contacts addGroup:params completion:done];
            } then:^(NSDictionary *result) {
                [weakSelf toast:@"Group added."];
                [weakSelf load];
            }];
        })]);
    [self setBodyViews:@[MHCard(rows), add]];
}

- (void)deleteGroup:(NSDictionary *)group {
    MHWeakSelf;
    [self confirm:[NSString stringWithFormat:@"Delete the group %@?", MHText(group[@"name"], @"")] message:@"Its contacts stay in your account."
           action:@"Delete" destructive:YES then:^{
        NSDictionary *params = @{@"group_id": group[@"id"] ?: @0};
        [weakSelf run:@"contacts.deleteGroup" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts deleteGroup:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Group deleted."];
            [weakSelf load];
        }];
    }];
}

/// A group in a sheet: rename (Save), members (select and remove), CSV import.
- (void)openGroup:(NSDictionary *)group {
    MHWeakSelf;
    id groupId = group[@"id"] ?: @0;
    NSDictionary *params = @{@"group_id": groupId, @"limit": @100, @"page": @1};
    [self run:@"contacts.listGroupContacts" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.contacts listGroupContacts:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf showGroup:group members:MHList(result, @[@"contacts", @"group_contacts"])];
    }];
}

- (void)showGroup:(NSDictionary *)group members:(NSArray<NSDictionary *> *)members {
    MHWeakSelf;
    id groupId = group[@"id"] ?: @0;
    NSMutableSet *picked = [NSMutableSet set];
    UITextField *name = MHField(@"Name", MHText(group[@"name"], @""));
    UITextField *description = MHField(@"Description", MHText(group[@"description"], @""));
    UITextView *csv = MHTextArea(@"", 100);
    csv.font = [UIFont monospacedSystemFontOfSize:13 weight:UIFontWeightRegular];
    NSMutableArray *views = [NSMutableArray arrayWithObjects:MHLabeled(@"Name", name), MHLabeled(@"Description", description), MHTitle(@"Contacts"), nil];
    if (members.count == 0) [views addObject:MHHint(@"No contacts in this group yet.")];
    for (NSDictionary *member in members) {
        id memberId = MHFirst(member, @[@"id", @"contact_id"]) ?: @0;
        [views addObject:MHSwitchRow([NSString stringWithFormat:@"%@ · %@", MHPersonName(member), MHText(member[@"email"], @"")], NO, ^(BOOL on) {
            if (on) [picked addObject:memberId]; else [picked removeObject:memberId];
        }, NULL)];
    }
    __block __weak MHSheetViewController *sheetRef;
    [views addObject:MHButton(@"Remove selected from group", MHButtonStyleDanger, ^{
        if (picked.count == 0) return;
        NSDictionary *body = @{@"group_id": groupId, @"contact_id": picked.allObjects};
        [sheetRef close];
        [weakSelf run:@"contacts.removeContactsFromGroup" params:body call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts removeContactsFromGroup:body completion:done];
        } then:^(NSDictionary *r) { [weakSelf toast:@"Removed from the group."]; [weakSelf load]; }];
    })];
    [views addObject:MHLabeled(@"Import CSV into this group: first_name,last_name,email per line", csv)];
    [views addObject:MHButton(@"Import", MHButtonStyleSecondary, ^{
        NSArray *rows = [weakSelf parseCSV:csv.text];
        if (rows.count == 0) return;
        NSDictionary *body = @{@"group_id": groupId, @"contacts": rows};
        [sheetRef close];
        [weakSelf run:@"contacts.importGroupContacts" params:body call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts importGroupContacts:body completion:done];
        } then:^(NSDictionary *r) { [weakSelf toast:@"Contacts imported."]; [weakSelf load]; }];
    })];
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:MHText(group[@"name"], @"Group") saveTitle:@"Save" views:views onSave:^(MHSheetViewController *s) {
        NSDictionary *body = @{@"group_id": groupId, @"name": name.text ?: @"", @"description": description.text ?: @""};
        [s close];
        [weakSelf run:@"contacts.editGroup" params:body call:^(MeetHourClient *c, MHResultBlock done) {
            [c.contacts editGroup:body completion:done];
        } then:^(NSDictionary *r) { [weakSelf toast:@"Group saved."]; [weakSelf load]; }];
    }];
    sheetRef = sheet;
    [sheet presentFrom:self];
}

/// "first,last,email" lines (an optional header row names the columns) as importGroupContacts rows.
- (NSArray<NSDictionary *> *)parseCSV:(NSString *)text {
    NSMutableArray *lines = [NSMutableArray array];
    for (NSString *line in [text componentsSeparatedByCharactersInSet:NSCharacterSet.newlineCharacterSet]) {
        NSString *trimmed = [line stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
        if (trimmed.length) [lines addObject:trimmed];
    }
    if (lines.count == 0) return @[];
    NSArray *columns = @[@"first_name", @"last_name", @"email"];
    NSArray *head = [[lines.firstObject lowercaseString] componentsSeparatedByString:@","];
    if ([head containsObject:@"email"]) {
        NSMutableArray *named = [NSMutableArray array];
        for (NSString *h in head) {
            NSString *key = [h stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
            [named addObject:@{@"firstname": @"first_name", @"lastname": @"last_name"}[key] ?: key];
        }
        columns = named;
        [lines removeObjectAtIndex:0];
    }
    NSMutableArray *rows = [NSMutableArray array];
    for (NSString *line in lines) {
        NSArray *cells = [line componentsSeparatedByString:@","];
        NSMutableDictionary *row = [NSMutableDictionary dictionary];
        [columns enumerateObjectsUsingBlock:^(NSString *key, NSUInteger i, BOOL *stop) {
            row[key] = i < cells.count ? [cells[i] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet] : @"";
        }];
        [rows addObject:row];
    }
    return rows;
}

@end
