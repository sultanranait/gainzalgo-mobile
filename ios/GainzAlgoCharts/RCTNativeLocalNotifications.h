#import <Foundation/Foundation.h>
#import <AppSpecs/AppSpecs.h>

NS_ASSUME_NONNULL_BEGIN

// Alert notifications posted straight from the app, no push server involved.
@interface RCTNativeLocalNotifications : NSObject <NativeLocalNotificationsSpec>
@end

NS_ASSUME_NONNULL_END
