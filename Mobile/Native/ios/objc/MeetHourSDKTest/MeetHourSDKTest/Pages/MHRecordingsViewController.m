//
//  MHRecordingsViewController.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Recordings (list, play, share, delete, default storage) and Transcriptions (quota, list, transcript).

#import "MHPages.h"
#import <AVKit/AVKit.h>

@interface MHRecordingsViewController ()
@property (nonatomic) NSInteger page;
@property (nonatomic) NSInteger totalPages;
@end

@implementation MHRecordingsViewController

- (instancetype)init {
    self = [super initWithTitle:@"Recordings" subtitle:@"Cloud recordings of your meetings." icon:@"film"
                        methods:@[@"recordings.listRecordings", @"recordings.getRecording", @"recordings.deleteRecording", @"storage.saveDefaultStorage"]];
    _page = 1;
    return self;
}

- (void)refresh {
    [self clearContent];
    MHWeakSelf;
    NSArray *storages = @[@"Local", @"Dropbox", @"OneDrive", @"Custom"];
    __block NSInteger chosen = 0;
    [self addContent:MHCard(@[MHTitle(@"Default storage"), MHHint(@"Where new recordings are saved."),
        MHMenuButton(@[@"Meet Hour cloud", @"Dropbox", @"OneDrive", @"Custom storage"], 0, ^(NSInteger index) { chosen = index; }),
        MHButton(@"Save default storage", MHButtonStyleSecondary, ^{
            NSDictionary *params = @{@"default_recording_storage": storages[chosen]};
            [weakSelf run:@"storage.saveDefaultStorage" params:params call:^(MeetHourClient *c, MHResultBlock done) {
                [c.storage saveDefaultStorage:params completion:done];
            } then:^(NSDictionary *result) {
                [weakSelf toast:[NSString stringWithFormat:@"New recordings go to %@.", storages[chosen]]];
            }];
        })])];
    UIStackView *list = MHCard(@[MHEmpty(@"Loading…")]);
    [self addContent:list];
    NSDictionary *params = @{@"limit": @20, @"page": @(self.page), @"filter_by": @"Local"};
    [self run:@"recordings.listRecordings" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.recordings listRecordings:params completion:done];
    } then:^(NSDictionary *result) {
        weakSelf.totalPages = MAX(1, MHInt(result[@"total_pages"], 1));
        [weakSelf render:result into:list];
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        for (UIView *view in [list.arrangedSubviews copy]) [view removeFromSuperview];
        [list addArrangedSubview:MHEmpty(@"No recordings.")];
    }];
}

/// Recordings come in lists per storage; they're merged and shown once each.
- (void)render:(NSDictionary *)result into:(UIStackView *)list {
    for (UIView *view in [list.arrangedSubviews copy]) [view removeFromSuperview];
    [list addArrangedSubview:MHTitle(@"Recordings")];
    NSMutableSet *seen = [NSMutableSet set];
    NSMutableArray *rows = [NSMutableArray array];
    for (NSString *key in @[@"meethour_recordings", @"dropbox_recordings", @"onedrive_recordings", @"custom_recordings", @"recordings"]) {
        for (NSDictionary *recording in MHList(result, @[key])) {
            NSString *recordingId = MHText(MHFirst(recording, @[@"recording_id", @"id"]), @"");
            if ([seen containsObject:recordingId]) continue;
            [seen addObject:recordingId];
            [rows addObject:recording];
        }
    }
    if (rows.count == 0) [list addArrangedSubview:MHEmpty(@"No recordings yet. Record a meeting to see it here.")];
    MHWeakSelf;
    for (NSDictionary *recording in rows) {
        id recordingId = MHFirst(recording, @[@"recording_id", @"id"]) ?: @0;
        NSString *detail = [NSString stringWithFormat:@"%@ · %@ · %@", MHFormatWhen(MHFirst(recording, @[@"recording_date", @"created_at"])),
                            MHText(MHFirst(recording, @[@"recording_size", @"size"]), @"—"), MHText(MHFirst(recording, @[@"duration", @"recording_duration"]), @"—")];
        UIStackView *texts = MHVStack(@[MHLabel(MHText(MHFirst(recording, @[@"recording_name", @"topic", @"meeting_name"]), @"Recording"), 15, UIFontWeightSemibold, MHTheme.text),
                                        MHHint(detail), MHHStack(@[MHBadge(MHText(MHFirst(recording, @[@"recording_type", @"storage"]), @"Local"), MHToneInfo), [[UIView alloc] init]], 0)], 3);
        [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
        [list addArrangedSubview:MHDivider()];
        [list addArrangedSubview:MHHStack(@[texts, MHSmallButton(@"Play", MHButtonStylePrimary, ^{ [weakSelf open:recordingId]; }),
                                            MHSmallButton(@"Delete", MHButtonStyleDanger, ^{ [weakSelf remove:recordingId]; })], 8)];
    }
    if (self.totalPages > 1) {
        UIStackView *pager = MHHStack(@[
            MHSmallButton(@"Previous", MHButtonStyleSecondary, ^{ if (weakSelf.page > 1) { weakSelf.page -= 1; [weakSelf refresh]; } }),
            MHHint([NSString stringWithFormat:@"Page %ld of %ld", (long)self.page, (long)self.totalPages]),
            MHSmallButton(@"Next", MHButtonStyleSecondary, ^{ if (weakSelf.page < weakSelf.totalPages) { weakSelf.page += 1; [weakSelf refresh]; } }),
        ], 10);
        pager.distribution = UIStackViewDistributionEqualCentering;
        [list addArrangedSubview:pager];
    }
}

/// getRecording, then play the file, or share the link when it isn't playable here.
- (void)open:(id)recordingId {
    MHWeakSelf;
    NSDictionary *params = @{@"recording_id": recordingId};
    [self run:@"recordings.getRecording" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.recordings getRecording:params completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *recording = MHObject(result, @[@"recording", @"data"]);
        NSString *link = MHText(MHFirst(recording, @[@"recording_path", @"video_share_url", @"download_url", @"url"]), @"");
        NSURL *url = [NSURL URLWithString:link];
        if (!url) {
            [weakSelf toast:@"This recording has no playable link."];
            return;
        }
        UIAlertController *sheet = [UIAlertController alertControllerWithTitle:MHText(recording[@"recording_name"], @"Recording") message:link
                                                                preferredStyle:UIAlertControllerStyleActionSheet];
        [sheet addAction:[UIAlertAction actionWithTitle:@"Play" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            AVPlayerViewController *player = [[AVPlayerViewController alloc] init];
            player.player = [AVPlayer playerWithURL:url];
            [weakSelf presentViewController:player animated:YES completion:^{ [player.player play]; }];
        }]];
        [sheet addAction:[UIAlertAction actionWithTitle:@"Share or download" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a) {
            UIActivityViewController *share = [[UIActivityViewController alloc] initWithActivityItems:@[url] applicationActivities:nil];
            share.popoverPresentationController.sourceView = weakSelf.view;
            [weakSelf presentViewController:share animated:YES completion:nil];
        }]];
        [sheet addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
        sheet.popoverPresentationController.sourceView = weakSelf.view;
        [weakSelf presentViewController:sheet animated:YES completion:nil];
    }];
}

- (void)remove:(id)recordingId {
    MHWeakSelf;
    [self confirm:@"Delete this recording?" message:@"The file is deleted from its storage. This cannot be undone." action:@"Delete" destructive:YES then:^{
        NSDictionary *params = @{@"recording_id": recordingId};
        [weakSelf run:@"recordings.deleteRecording" params:params call:^(MeetHourClient *c, MHResultBlock done) {
            [c.recordings deleteRecording:params completion:done];
        } then:^(NSDictionary *result) {
            [weakSelf toast:@"Recording deleted."];
            [weakSelf refresh];
        }];
    }];
}

@end

#pragma mark - Transcriptions

@implementation MHTranscriptionsViewController

- (instancetype)init {
    return [super initWithTitle:@"Transcriptions" subtitle:@"Meeting transcripts and your transcription quota." icon:@"text.quote"
                        methods:@[@"recordings.getTranscriptionQuota", @"recordings.listTranscriptions", @"recordings.viewTranscription"]];
}

- (void)refresh {
    [self clearContent];
    UIStackView *quota = MHHStack(@[MHStatTile(@"Used (min)", @"…"), MHStatTile(@"Total (min)", @"…"), MHStatTile(@"Left (min)", @"…")], 10);
    quota.distribution = UIStackViewDistributionFillEqually;
    quota.alignment = UIStackViewAlignmentFill;
    [self addContent:quota];
    UIStackView *list = MHCard(@[MHEmpty(@"Loading…")]);
    [self addContent:list];
    MHWeakSelf;
    [self run:@"recordings.getTranscriptionQuota" params:@{} call:^(MeetHourClient *c, MHResultBlock done) {
        [c.recordings getTranscriptionQuota:@{} completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *q = MHObject(result, @[@"quota", @"data"]);
        NSArray *values = @[MHText(MHFirst(q, @[@"used_min", @"used_minutes", @"used"]), @"0"),
                            MHText(MHFirst(q, @[@"max_transcription_min", @"total_minutes", @"total"]), @"—"),
                            MHText(MHFirst(q, @[@"remaining_min", @"remaining_minutes", @"remaining"]), @"—")];
        NSArray *labels = @[@"Used (min)", @"Total (min)", @"Left (min)"];
        for (UIView *tile in [quota.arrangedSubviews copy]) [tile removeFromSuperview];
        for (NSUInteger i = 0; i < 3; i++) [quota addArrangedSubview:MHStatTile(labels[i], values[i])];
    }];
    NSDictionary *params = @{@"limit": @20, @"page": @1};
    [self run:@"recordings.listTranscriptions" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.recordings listTranscriptions:params completion:done];
    } then:^(NSDictionary *result) {
        for (UIView *view in [list.arrangedSubviews copy]) [view removeFromSuperview];
        [list addArrangedSubview:MHTitle(@"Transcripts")];
        NSArray *rows = MHList(result, @[@"transcriptions"]);
        if (rows.count == 0) [list addArrangedSubview:MHEmpty(@"No transcripts yet. Turn on transcription in a meeting to get one.")];
        for (NSDictionary *row in rows) {
            id transcriptionId = MHFirst(row, @[@"transcription_id", @"id"]) ?: @0;
            UIStackView *texts = MHVStack(@[MHLabel(MHText(MHFirst(row, @[@"topic", @"meeting_name", @"meeting_id"]), @"Transcript"), 15, UIFontWeightSemibold, MHTheme.text),
                                            MHHint([NSString stringWithFormat:@"%@ · %@", MHFormatWhen(MHFirst(row, @[@"created_at", @"date"])), MHText(row[@"language"], @"—")])], 2);
            [texts setContentHuggingPriority:UILayoutPriorityDefaultLow forAxis:UILayoutConstraintAxisHorizontal];
            [list addArrangedSubview:MHDivider()];
            [list addArrangedSubview:MHHStack(@[texts, MHSmallButton(@"View", MHButtonStylePrimary, ^{ [weakSelf view:transcriptionId]; })], 8)];
        }
    } failed:^(NSError *error) {
        [weakSelf showError:error];
        for (UIView *view in [list.arrangedSubviews copy]) [view removeFromSuperview];
        [list addArrangedSubview:MHEmpty(@"No transcripts.")];
    }];
}

- (void)view:(id)transcriptionId {
    MHWeakSelf;
    NSDictionary *params = @{@"transcription_id": transcriptionId};
    [self run:@"recordings.viewTranscription" params:params call:^(MeetHourClient *c, MHResultBlock done) {
        [c.recordings viewTranscription:params completion:done];
    } then:^(NSDictionary *result) {
        NSDictionary *transcript = MHObject(result, @[@"transcription", @"data"]);
        NSArray *lines = MHList(transcript, @[@"transcript", @"segments", @"lines"]);
        NSMutableArray *views = [NSMutableArray array];
        for (NSDictionary *line in lines) {
            NSString *who = MHText(MHFirst(line, @[@"speaker", @"name", @"participant"]), @"");
            NSString *at = MHText(MHFirst(line, @[@"time", @"start", @"timestamp"]), @"");
            [views addObject:MHVStack(@[MHLabel([NSString stringWithFormat:@"%@  %@", who, at], 12, UIFontWeightSemibold, MHTheme.muted),
                                        MHLabel(MHText(MHFirst(line, @[@"text", @"content"]), @""), 15, UIFontWeightRegular, MHTheme.text)], 2)];
        }
        if (views.count == 0) {
            id text = MHFirst(transcript, @[@"transcript", @"text", @"content"]);
            [views addObject:[text isKindOfClass:NSString.class] ? MHLabel(text, 15, UIFontWeightRegular, MHTheme.text) : MHCodeBlock(MHPrettyJSON(result))];
        }
        [[[MHSheetViewController alloc] initWithTitle:[NSString stringWithFormat:@"Transcript #%@", MHText(transcriptionId, @"")] saveTitle:nil views:views onSave:nil] presentFrom:weakSelf];
    }];
}

@end
