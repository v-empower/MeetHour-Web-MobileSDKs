//
//  MHSession.m
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//

#import "MHSession.h"

NSNotificationName const MHSessionDidChangeNotification = @"MHSessionDidChange";
NSNotificationName const MHJoinRequestedNotification = @"MHJoinRequested";
NSNotificationName const MHShowSettingsNotification = @"MHShowSettings";

static NSString *const MHBackendKey = @"backend_url";
static NSString *const MHApiKey = @"api_url";

@implementation MHApiCall
@end

@implementation MHJoinRequest
+ (instancetype)requestWithMeetingId:(NSString *)meetingId jwt:(NSString *)jwt pcode:(NSString *)pcode label:(NSString *)label {
    MHJoinRequest *request = [[MHJoinRequest alloc] init];
    request.meetingId = meetingId;
    request.jwt = jwt;
    request.pcode = pcode;
    request.label = label;
    return request;
}
@end

@interface MHSession ()
@property (nonatomic, strong, nullable) MeetHourClient *client;
@property (nonatomic) BOOL connecting;
@property (nonatomic, copy, nullable) NSString *userEmail;
@property (nonatomic, copy, nullable) NSString *connectError;
@property (nonatomic, strong) NSMutableArray<MHApiCall *> *log;
@property (nonatomic, copy) NSString *apiURL;
@end

@implementation MHSession

+ (MHSession *)shared {
    static MHSession *session;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        session = [[MHSession alloc] init];
    });
    return session;
}

- (instancetype)init {
    if ((self = [super init])) {
        _log = [NSMutableArray array];
        _backendURL = [NSUserDefaults.standardUserDefaults stringForKey:MHBackendKey]
            ?: [NSBundle.mainBundle objectForInfoDictionaryKey:@"MeetHourBackendURL"] ?: @"";
        _apiURL = [self defaultApiURL];
        NSString *saved = [NSUserDefaults.standardUserDefaults stringForKey:MHApiKey];
        if (saved.length) _apiURL = saved;
    }
    return self;
}

- (BOOL)isConnected {
    return self.client != nil;
}

- (NSArray<MHApiCall *> *)calls {
    return [self.log copy];
}

- (void)changed {
    [NSNotificationCenter.defaultCenter postNotificationName:MHSessionDidChangeNotification object:self];
}

- (void)saveBackendURL:(NSString *)url {
    self.backendURL = [url stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    [NSUserDefaults.standardUserDefaults setObject:self.backendURL forKey:MHBackendKey];
}

- (NSString *)defaultApiURL {
    return [NSBundle.mainBundle objectForInfoDictionaryKey:@"MeetHourApiURL"] ?: MeetHourClient.defaultBaseURL;
}

- (void)saveApiURL:(NSString *)url {
    NSString *trimmed = [url stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    self.apiURL = trimmed.length ? trimmed : [self defaultApiURL];
    [NSUserDefaults.standardUserDefaults setObject:trimmed forKey:MHApiKey];
}

- (NSURL *)backendURLWithPath:(NSString *)path {
    NSString *base = self.backendURL;
    while ([base hasSuffix:@"/"]) base = [base substringToIndex:base.length - 1];
    return [NSURL URLWithString:[base stringByAppendingFormat:@"/%@", path]];
}

/// Sends a request to the backend and decodes the JSON answer. Errors: HTTP >= 400 with {"message"}.
- (void)backendRequest:(NSString *)method path:(NSString *)path completion:(void (^)(NSDictionary *json, NSString *error))completion {
    NSURL *url = [self backendURLWithPath:path];
    if (!url || self.backendURL.length == 0) {
        completion(nil, @"Enter your token backend URL in Settings.");
        return;
    }
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:20];
    request.HTTPMethod = method;
    [request setValue:@"application/json" forHTTPHeaderField:@"Accept"];
    if ([method isEqualToString:@"POST"]) {
        [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
        request.HTTPBody = [@"{}" dataUsingEncoding:NSUTF8StringEncoding];
    }
    [[NSURLSession.sharedSession dataTaskWithRequest:request completionHandler:^(NSData *data, NSURLResponse *response, NSError *error) {
        NSInteger status = [(NSHTTPURLResponse *)response statusCode];
        id json = data.length ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
        NSDictionary *dict = [json isKindOfClass:NSDictionary.class] ? json : nil;
        NSString *failure = nil;
        if (error) {
            failure = [NSString stringWithFormat:@"Could not reach the token backend at %@ (%@).", self.backendURL, error.localizedDescription];
        } else if (status >= 400) {
            failure = [NSString stringWithFormat:@"Token backend: %@", dict[@"message"] ?: dict[@"error"] ?: [NSString stringWithFormat:@"HTTP %ld", (long)status]];
        } else if (!dict) {
            failure = @"The token backend did not answer with JSON.";
        }
        dispatch_async(dispatch_get_main_queue(), ^{
            completion(failure ? nil : dict, failure);
        });
    }] resume];
}

- (void)connectWithCompletion:(void (^)(BOOL ok))completion {
    self.connecting = YES;
    self.connectError = nil;
    [self changed];
    [self backendRequest:@"POST" path:@"token" completion:^(NSDictionary *json, NSString *error) {
        NSString *token = [json[@"access_token"] isKindOfClass:NSString.class] ? json[@"access_token"] : nil;
        if (error || token.length == 0) {
            self.client = nil;
            self.connecting = NO;
            self.connectError = error ?: @"The token backend answered without an access_token.";
            [self changed];
            if (completion) completion(NO);
            return;
        }
        self.client = [[MeetHourClient alloc] initWithAccessToken:token baseURL:self.apiURL];
        // The backend may say who it signed in as; user details read billing data too and can fail on a local API.
        NSDictionary *user = [json[@"user"] isKindOfClass:NSDictionary.class] ? json[@"user"] : nil;
        self.userEmail = [user[@"email"] isKindOfClass:NSString.class] ? user[@"email"] : nil;
        MHApiCall *call = [[MHApiCall alloc] init];
        call.method = @"account.getUserDetails";
        call.request = @{};
        [self.client.account getUserDetails:@{} completion:^(NSDictionary *result, NSError *detailsError) {
            call.response = result;
            call.error = detailsError ? [MeetHourErrors messageOf:detailsError] : nil;
            [self record:call];
            NSDictionary *data = [result[@"data"] isKindOfClass:NSDictionary.class] ? result[@"data"] : nil;
            if ([data[@"email"] isKindOfClass:NSString.class]) self.userEmail = data[@"email"];
            self.connecting = NO;
            [self changed];
            if (completion) completion(YES);
        }];
    }];
}

- (void)disconnect {
    self.client = nil;
    self.userEmail = nil;
    self.connectError = nil;
    [self changed];
}

- (void)record:(MHApiCall *)call {
    [self.log insertObject:call atIndex:0];
    if (self.log.count > 30) [self.log removeLastObject];
}

- (MHApiCall *)lastCallOf:(NSArray<NSString *> *)methods {
    for (MHApiCall *call in self.log) {
        if ([methods containsObject:call.method]) return call;
    }
    return nil;
}

- (void)requestJoin:(MHJoinRequest *)request {
    [NSNotificationCenter.defaultCenter postNotificationName:MHJoinRequestedNotification object:self userInfo:@{@"request": request}];
}

- (void)backendGet:(NSString *)path completion:(void (^)(NSDictionary *, NSString *))completion {
    [self backendRequest:@"GET" path:path completion:completion];
}

@end
