//
//  MHMeetingsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Meetings (four lists with paging) and Meeting details.

#import "MHPages.h"

/// You organize this meeting: the API marks it is_editable 1 (missing means yours). Organizers archive or delete;
/// cancelMeeting is the invitee's decline, and the API answers 403 when the organizer calls it.
static BOOL MHIsOrganizer(NSDictionary *meeting) {
    id editable = meeting[@"is_editable"];
    return !editable || editable == NSNull.null || MHInt(editable, 1) != 0;
}

/// A meeting setting from meeting.settings (an object in viewMeeting, a JSON string in the lists).
static id MHSetting(NSDictionary *meeting, NSString *key) {
    NSDictionary *settings = MHDictionary(meeting[@"settings"] ?: meeting[@"meeting_settings"]);
    id value = settings[key] ?: settings[key.lowercaseString];
    if (value && value != NSNull.null) return value;
    NSArray *options = [settings[@"options"] isKindOfClass:NSArray.class] ? settings[@"options"] : nil;
    return options ? @([options containsObject:key]) : nil;
}

typedef NS_ENUM(NSInteger, MHMeetingList) { MHMeetingListUpcoming, MHMeetingListPast, MHMeetingListMissed, MHMeetingListArchived };

@interface MHMeetingsViewController ()
@property (nonatomic) MHMeetingList list;
@property (nonatomic) NSInteger page;
@property (nonatomic) NSInteger totalPages;
@property (nonatomic, strong) NSMutableArray<NSDictionary *> *meetings;
@property (nonatomic, strong) UIStackView *listCard;
@property (nonatomic) BOOL appeared;
@end

@implementation MHMeetingsViewController

- (instancetype)init {
    self = [super initWithTitle:@"Meetings" subtitle:@"Upcoming, past, missed and archived meetings." icon:@"calendar"
                        methods:@[@"meetings.upcomingMeetings", @"meetings.completedMeetings", @"meetings.missedMeetings", @"meetings.archivedMeetings",
                                  @"meetings.archiveMeeting", @"meetings.deleteMeeting", @"meetings.cancelMeeting"]];
    _meetings = [NSMutableArray array];
    return self;
}

- (void)viewWillAppear:(BOOL)animated {
    [super viewWillAppear:animated];
    // Back from the details or the schedule form: the list may have changed.
    if (self.appeared && self.listCard && MHSession.shared.isConnected) [self loadReset:YES];
    self.appeared = YES;
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    [self addContent:MHSegmented(@[@"Upcoming", @"Past", @"Missed", @"Archived"], self.list, ^(NSInteger index) {
        weakSelf.list = index;
        [weakSelf loadReset:YES];
    })];
    self.listCard = MHCard(@[]);
    self.listCard.spacing = 0;
    [self addContent:self.listCard];
    [self loadReset:YES];
}

- (void)loadReset:(BOOL)reset {
    if (reset) {
        self.page = 1;
        [self.meetings removeAllObjects];
        [self clearAlerts];
        [self renderList:YES];
    }
    NSDictionary *params = @{@"limit": @10, @"page": @(self.page)};
    NSArray *methods = @[@"meetings.upcomingMeetings", @"meetings.completedMeetings", @"meetings.missedMeetings", @"meetings.archivedMeetings"];
    MHMeetingList list = self.list;
    MHWeakSelf;
    [self run:methods[list] params:params call:^(MeetHourClient *c, MHResultBlock done) {
        switch (list) {
            case MHMeetingListUpcoming: [c.meetings upcomingMeetings:params completion:done]; break;
            case MHMeetingListPast: [c.meetings completedMeetings:params completion:done]; break;
            case MHMeetingListMissed: [c.meetings missedMeetings:params completion:done]; break;
            case MHMeetingListArchived: [c.meetings archivedMeetings:params completion:done]; break;
        }
    } then:^(NSDictionary *result) {
        if (list != weakSelf.list) return;
        [weakSelf.meetings addObjectsFromArray:MHList(result, @[@"meetings", @"archived_meetings"])];
        weakSelf.totalPages = MAX(1, MHInt(result[@"total_pages"], 1));
        [weakSelf renderList:NO];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        [weakSelf renderList:NO];
    }];
}

- (void)renderList:(BOOL)loading {
    for (UIView *view in [self.listCard.arrangedSubviews copy]) [view removeFromSuperview];
    if (loading) {
        [self.listCard addArrangedSubview:MHEmpty(@"Loading…")];
        return;
    }
    if (self.meetings.count == 0) {
        NSString *name = @[@"upcoming", @"past", @"missed", @"archived"][self.list];
        [self.listCard addArrangedSubview:MHEmpty([NSString stringWithFormat:@"No %@ meetings.", name])];
        return;
    }
    [self.meetings enumerateObjectsUsingBlock:^(NSDictionary *meeting, NSUInteger index, BOOL *stop) {
        if (index > 0) [self.listCard addArrangedSubview:MHDivider()];
        [self.listCard addArrangedSubview:[self rowFor:meeting]];
    }];
    if (self.page < self.totalPages) {
        MHWeakSelf;
        NSString *title = [NSString stringWithFormat:@"Load more (page %ld of %ld)", (long)self.page + 1, (long)self.totalPages];
        UIButton *more = MHButton(title, MHButtonStyleSecondary, ^{
            weakSelf.page += 1;
            [weakSelf loadReset:NO];
        });
        UIStackView *wrap = MHVStack(@[more], 0);
        wrap.layoutMarginsRelativeArrangement = YES;
        wrap.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(12, 0, 0, 0);
        [self.listCard addArrangedSubview:wrap];
    }
}

/// Day and time column, title, length, badges, Join and the organizer's or invitee's actions.
- (UIView *)rowFor:(NSDictionary *)meeting {
    MHWeakSelf;
    NSString *meetingId = MHText(meeting[@"meeting_id"], @"");
    NSDate *start = MHParseDate(MHFirst(meeting, @[@"meeting_at", @"start_time"]));
    UIStackView *when = MHVStack(@[MHLabel(start ? MHFormatDay(start) : MHText(meeting[@"meeting_at"], @"—"), 13, UIFontWeightMedium, MHTheme.text),
                                   MHLabel(start ? MHFormatTime(start) : @"", 13, UIFontWeightRegular, MHTheme.muted)], 2);
    [when.widthAnchor constraintEqualToConstant:86].active = YES;

    BOOL organizer = MHIsOrganizer(meeting);
    NSMutableArray *badges = [NSMutableArray arrayWithObject:MHBadge(organizer ? @"Organizer" : @"Invited", organizer ? MHToneSuccess : MHToneViolet)];
    if (MHInt(meeting[@"is_recurring"], 0) == 1) [badges addObject:MHBadge(@"Recurring", MHToneInfo)];
    [badges addObject:[[UIView alloc] init]];
    UIStackView *details = MHVStack(@[MHLabel(MHText(meeting[@"topic"], @"Untitled meeting"), 16, UIFontWeightSemibold, MHTheme.text),
                                      MHHint([NSString stringWithFormat:@"%@ · %@", MHFormatDuration(meeting[@"duration"]), meetingId]),
                                      MHHStack(badges, 6)], 4);
    UIStackView *top = MHHStack(@[when, details], 10);
    top.alignment = UIStackViewAlignmentTop;

    NSMutableArray *actions = [NSMutableArray arrayWithObject:MHSmallButton(@"Join", MHButtonStylePrimary, ^{
        [MHSession.shared requestJoin:[MHJoinRequest requestWithMeetingId:meetingId jwt:nil pcode:nil label:nil]];
    })];
    [actions addObject:MHSmallButton(@"View", MHButtonStyleSecondary, ^{
        [weakSelf.navigationController pushViewController:[[MHMeetingDetailsViewController alloc] initWithMeetingId:meetingId] animated:YES];
    })];
    if (organizer && self.list != MHMeetingListArchived) {
        [actions addObject:MHSmallButton(@"Archive", MHButtonStyleSecondary, ^{ [weakSelf archive:meeting]; })];
    }
    if (organizer) {
        [actions addObject:MHSmallButton(@"Delete", MHButtonStyleDanger, ^{ [weakSelf remove:meeting]; })];
    } else {
        [actions addObject:MHSmallButton(@"Decline", MHButtonStyleDanger, ^{ [weakSelf decline:meeting]; })];
    }
    [actions addObject:[[UIView alloc] init]];
    UIStackView *row = MHVStack(@[top, MHHStack(actions, 8)], 10);
    row.layoutMarginsRelativeArrangement = YES;
    row.directionalLayoutMargins = NSDirectionalEdgeInsetsMake(12, 0, 12, 0);
    return row;
}

- (void)archive:(NSDictionary *)meeting {
    MHWeakSelf;
    [self confirm:@"Archive this meeting?" message:@"It moves to the Archived tab." action:@"Archive" destructive:NO then:^{
        NSDictionary *params = @{@"id": meeting[@"id"] ?: @"", @"meeting_id": meeting[@"meeting_id"] ?: @""};
        [weakSelf run:@"meetings.archiveMeeting" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.meetings archiveMeeting:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Meeting archived."];
            [weakSelf loadReset:YES];
        }];
    }];
}

- (void)remove:(NSDictionary *)meeting {
    MHWeakSelf;
    NSString *meetingId = MHText(meeting[@"meeting_id"], @"");
    NSString *message = [NSString stringWithFormat:@"Deletes \"%@\" (%@) and its occurrences. This cannot be undone.", MHText(meeting[@"topic"], @""), meetingId];
    [self confirm:@"Delete meeting?" message:message action:@"Delete" destructive:YES then:^{
        NSDictionary *params = @{@"meeting_id": meetingId};
        [weakSelf run:@"meetings.deleteMeeting" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.meetings deleteMeeting:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Meeting deleted."];
            [weakSelf loadReset:YES];
        }];
    }];
}

- (void)decline:(NSDictionary *)meeting {
    MHWeakSelf;
    NSString *message = [NSString stringWithFormat:@"Tells the organizer you won't attend \"%@\".", MHText(meeting[@"topic"], @"")];
    [self confirm:@"Decline this meeting?" message:message action:@"Decline" destructive:YES then:^{
        NSDictionary *params = @{@"meeting_id": meeting[@"meeting_id"] ?: @""};
        [weakSelf run:@"meetings.cancelMeeting" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.meetings cancelMeeting:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Meeting declined."];
            [weakSelf loadReset:YES];
        }];
    }];
}

@end

#pragma mark - Meeting details

@interface MHMeetingDetailsViewController ()
@property (nonatomic, copy) NSString *meetingId;
@end

@implementation MHMeetingDetailsViewController

- (instancetype)initWithMeetingId:(NSString *)meetingId {
    self = [super initWithTitle:@"Meeting details" subtitle:@"What the meeting is, who is invited, and its occurrences." icon:@"calendar.badge.clock"
                        methods:@[@"meetings.viewMeeting", @"meetings.archiveMeeting", @"meetings.deleteMeeting", @"meetings.cancelMeeting",
                                  @"meetings.updateOccurrence", @"meetings.deleteOccurrence"]];
    _meetingId = [meetingId copy];
    return self;
}

- (void)refresh {
    [self clearContent];
    [self addContent:MHCard(@[MHEmpty(@"Loading…")])];
    NSDictionary *params = @{@"meeting_id": self.meetingId};
    MHWeakSelf;
    [self run:@"meetings.viewMeeting" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.meetings viewMeeting:params completion:done];
    } then:^(NSDictionary *result) {
        [weakSelf render:result];
    } failed:^(NSError *error) {
        [weakSelf clearContent];
        [weakSelf showError:error];
    }];
}

- (void)render:(NSDictionary *)result {
    [self clearContent];
    MHWeakSelf;
    NSDictionary *meeting = MHObject(result, @[@"meeting"]);
    BOOL organizer = MHIsOrganizer(meeting);
    NSString *(^onOff)(NSString *, BOOL) = ^NSString *(NSString *key, BOOL missingMeansOn) {
        id value = MHSetting(meeting, key);
        if (!value) return missingMeansOn ? @"On" : @"Off";
        return MHBool(value) ? @"On" : @"Off";
    };
    [self addContent:MHCard(@[
        MHTitle(MHText(meeting[@"topic"], @"Untitled meeting")),
        MHHStack(@[MHBadge(organizer ? @"Organizer" : @"Invited", organizer ? MHToneSuccess : MHToneViolet),
                   MHInt(meeting[@"is_recurring"], 0) == 1 ? MHBadge(@"Recurring", MHToneInfo) : [[UIView alloc] init], [[UIView alloc] init]], 6),
        MHKeyValue(@"Meeting ID", self.meetingId),
        MHKeyValue(@"Starts", MHFormatWhen(MHFirst(meeting, @[@"meeting_at", @"start_time"]))),
        MHKeyValue(@"Duration", MHFormatDuration(meeting[@"duration"])),
        MHKeyValue(@"Time zone", MHText(meeting[@"timezone"], @"")),
        MHKeyValue(@"Passcode", MHText(MHFirst(meeting, @[@"passcode", @"pcode"]), @"")),
        MHKeyValue(@"Agenda", MHText(meeting[@"agenda"], @"")),
        MHKeyValue(@"Join link", MHText(MHFirst(meeting, @[@"joinURL", @"join_url", @"meeting_link"]), @"")),
        MHKeyValue(@"Organizer", MHText(MHObject(meeting, @[@"organizer"])[@"email"], @"")),
    ])];
    [self addContent:MHCard(@[MHTitle(@"Meeting tools"),
        MHKeyValue(@"Whiteboard", onOff(@"WHITE_BOARD", NO)),
        MHKeyValue(@"LivePad", onOff(@"LIVEPAD", NO)),
        MHKeyValue(@"Presentation mode", onOff(@"PRESENTATION_MODE", YES)),
        MHKeyValue(@"Share audio", onOff(@"SHARE_AUDIO", YES)),
        MHKeyValue(@"Share video", onOff(@"SHARE_VIDEO", YES)),
    ])];

    NSMutableArray *actions = [NSMutableArray arrayWithObject:MHButton(@"Join", MHButtonStylePrimary, ^{
        [MHSession.shared requestJoin:[MHJoinRequest requestWithMeetingId:weakSelf.meetingId jwt:nil pcode:nil label:nil]];
    })];
    if (organizer) {
        [actions addObject:MHButton(@"Edit", MHButtonStyleSecondary, ^{
            [weakSelf.navigationController pushViewController:[[MHScheduleViewController alloc] initWithMeetingId:weakSelf.meetingId] animated:YES];
        })];
        [actions addObject:MHButton(@"Delete meeting", MHButtonStyleDanger, ^{
            [weakSelf confirm:@"Delete meeting?" message:@"Deletes the meeting and all its occurrences. This cannot be undone." action:@"Delete" destructive:YES then:^{
                NSDictionary *params = @{@"meeting_id": weakSelf.meetingId};
                [weakSelf run:@"meetings.deleteMeeting" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                    [c.meetings deleteMeeting:params completion:done];
                } then:^(NSDictionary *r) {
                    [weakSelf.navigationController popViewControllerAnimated:YES];
                }];
            }];
        })];
    } else {
        [actions addObject:MHButton(@"Decline", MHButtonStyleDanger, ^{
            [weakSelf confirm:@"Decline this meeting?" message:@"Tells the organizer you won't attend." action:@"Decline" destructive:YES then:^{
                NSDictionary *params = @{@"meeting_id": weakSelf.meetingId};
                [weakSelf run:@"meetings.cancelMeeting" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                    [c.meetings cancelMeeting:params completion:done];
                } then:^(NSDictionary *r) {
                    [weakSelf.navigationController popViewControllerAnimated:YES];
                }];
            }];
        })];
    }
    [self addContent:MHVStack(actions, 8)];

    NSArray *attendees = MHList(result, @[@"meeting_attendees"]);
    NSMutableArray *people = [NSMutableArray arrayWithObject:MHTitle(@"Invited")];
    for (NSDictionary *person in attendees) {
        [people addObject:MHKeyValue(MHPersonName(person), MHText(person[@"email"], @""))];
    }
    if (attendees.count == 0) [people addObject:MHHint(@"No one else is invited.")];
    [self addContent:MHCard(people)];

    NSArray *occurrences = MHList(result, @[@"occurrences"]);
    if (organizer && (MHInt(meeting[@"is_recurring"], 0) == 1 || occurrences.count > 1)) {
        NSMutableArray *rows = [NSMutableArray arrayWithObjects:MHTitle(@"Occurrences"), MHHint(@"Change or remove one date of the series."), nil];
        for (NSDictionary *occurrence in occurrences) {
            id occurrenceId = MHFirst(occurrence, @[@"occurrence_id", @"id"]) ?: @"";
            [rows addObject:MHDivider()];
            [rows addObject:MHLabel(MHFormatWhen(MHFirst(occurrence, @[@"meeting_at", @"start_time", @"occurrence"])), 15, UIFontWeightMedium, MHTheme.text)];
            UIStackView *buttons = MHHStack(@[
                MHSmallButton(@"Edit this occurrence", MHButtonStyleSecondary, ^{ [weakSelf editOccurrence:occurrenceId timezone:MHText(meeting[@"timezone"], @"UTC")]; }),
                MHSmallButton(@"Delete this occurrence", MHButtonStyleDanger, ^{ [weakSelf deleteOccurrence:occurrenceId]; }),
                [[UIView alloc] init]], 8);
            [rows addObject:buttons];
        }
        if (occurrences.count == 0) [rows addObject:MHHint(@"No occurrences left.")];
        [self addContent:MHCard(rows)];
    }
}

- (void)editOccurrence:(id)occurrenceId timezone:(NSString *)timezone {
    MHWeakSelf;
    UIDatePicker *picker = [[UIDatePicker alloc] init];
    picker.datePickerMode = UIDatePickerModeDateAndTime;
    picker.preferredDatePickerStyle = UIDatePickerStyleInline;
    picker.tintColor = MHTheme.primary;
    MHSheetViewController *sheet = [[MHSheetViewController alloc] initWithTitle:@"Edit occurrence" saveTitle:@"Save"
                                                                          views:@[MHHint([NSString stringWithFormat:@"New date and time (%@).", timezone]), picker]
                                                                         onSave:^(MHSheetViewController *s) {
        NSDictionary *params = @{@"meeting_id": weakSelf.meetingId, @"occurrence_id": occurrenceId,
                                 @"meeting_date": MHFormatDate(picker.date, @"dd-MM-yyyy"), @"meeting_time": MHFormatDate(picker.date, @"hh:mm"),
                                 @"meeting_meridiem": MHFormatDate(picker.date, @"a"), @"timezone": timezone};
        [s close];
        [weakSelf run:@"meetings.updateOccurrence" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.meetings updateOccurrence:params completion:done];
        } then:^(NSDictionary *r) {
            [weakSelf toast:@"Occurrence updated."];
            [weakSelf refresh];
        }];
    }];
    [sheet presentFrom:self];
}

- (void)deleteOccurrence:(id)occurrenceId {
    MHWeakSelf;
    [self confirm:@"Delete this occurrence?" message:@"Removes this date from the series. The other occurrences stay." action:@"Delete" destructive:YES then:^{
        NSDictionary *params = @{@"meeting_id": weakSelf.meetingId, @"occurrence_id": occurrenceId};
        [weakSelf run:@"meetings.deleteOccurrence" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.meetings deleteOccurrence:params completion:done];
        } then:^(NSDictionary *r) {
            [weakSelf toast:@"Occurrence deleted."];
            [weakSelf refresh];
        }];
    }];
}

@end
