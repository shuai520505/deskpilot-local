#import <Cocoa/Cocoa.h>
#import <ApplicationServices/ApplicationServices.h>
#import <unistd.h>

static void reply(NSDictionary *value) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:value options:0 error:nil];
    fwrite(data.bytes, 1, data.length, stdout);
    fputc('\n', stdout);
    fflush(stdout);
}

static void fail(NSString *message) {
    reply(@{@"error":message});
    exit(1);
}

static void approve(NSString *message) {
    [NSApp activateIgnoringOtherApps:YES];
    NSAlert *alert = [NSAlert new];
    alert.messageText = @"DeskPilot | Allow once?";
    alert.informativeText = message;
    alert.alertStyle = NSAlertStyleWarning;
    [alert addButtonWithTitle:@"Deny"];
    [alert addButtonWithTitle:@"Allow once"];
    NSModalResponse answer = [alert runModal];
    [NSApp hide:nil];
    if (answer != NSAlertSecondButtonReturn) fail(@"Denied");
}

static void share(NSDictionary *req) {
    int seconds = [req[@"seconds"] intValue];
    int frames = [req[@"frames"] intValue];
    if (seconds < 1 || seconds > 60 || frames < 1 || frames > 1200) fail(@"Invalid capture limit");
    approve([NSString stringWithFormat:@"Share your entire primary screen with %@?\nLimit: %d frame(s), %d seconds. Close private windows first.",
             req[@"destination"],frames,seconds]);
    if (frames == 1) {
        reply(@{@"sharing":@YES});
        sleep(seconds);
        return;
    }
    NSRect display = NSScreen.screens.firstObject.visibleFrame;
    NSRect bounds = NSMakeRect(NSMinX(display)+10,NSMaxY(display)-50,235,40);
    NSPanel *panel = [[NSPanel alloc] initWithContentRect:bounds
                       styleMask:NSWindowStyleMaskNonactivatingPanel|NSWindowStyleMaskBorderless
                       backing:NSBackingStoreBuffered defer:NO];
    panel.level = NSFloatingWindowLevel;
    panel.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces |
                               NSWindowCollectionBehaviorFullScreenAuxiliary;
    panel.hidesOnDeactivate = NO;
    NSButton *stop = [NSButton buttonWithTitle:@"DeskPilot  |  Stop sharing"
                    target:NSApp action:@selector(terminate:)];
    stop.frame = panel.contentView.bounds;
    panel.contentView = stop;
    [NSApp unhideWithoutActivation];
    [panel orderFrontRegardless];
    [NSTimer scheduledTimerWithTimeInterval:seconds repeats:NO block:^(NSTimer *timer) {
        [NSApp terminate:nil];
    }];
    reply(@{@"sharing":@YES});
    [NSApp run];
}

static void post(CGEventRef event) {
    if (!event) fail(@"Could not create event");
    CGEventPost(kCGHIDEventTap,event);
    CFRelease(event);
}

static CGEventRef makeKey(CGKeyCode code, NSString *text, bool down) {
    CGEventRef event = CGEventCreateKeyboardEvent(NULL,code,down);
    if (!event) fail(@"Could not create key event");
    if (text) {
        UniChar units[32];
        if(text.length>32) fail(@"Unsupported character sequence");
        [text getCharacters:units range:NSMakeRange(0,text.length)];
        CGEventKeyboardSetUnicodeString(event,text.length,units);
    }
    return event;
}

static void keyEvent(CGKeyCode code,NSString *text) {
    post(makeKey(code,text,true));
    post(makeKey(code,text,false));
}

static CGPoint position(CGRect bounds, CGSize pixels, int x, int y) {
    return CGPointMake(bounds.origin.x+x*bounds.size.width/pixels.width,
                       bounds.origin.y+y*bounds.size.height/pixels.height);
}

static CGSize pixels(CGDirectDisplayID display) {
    CGDisplayModeRef mode=CGDisplayCopyDisplayMode(display);
    if (!mode) fail(@"Missing display mode");
    CGSize size=CGSizeMake(CGDisplayModeGetPixelWidth(mode),CGDisplayModeGetPixelHeight(mode));
    CGDisplayModeRelease(mode);
    return size;
}

static void input(NSDictionary *req, NSRunningApplication *target) {
    if (!target) fail(@"Focus an application before requesting input");
    if (!CGPreflightPostEventAccess()) fail(@"Grant Accessibility permission to the launching app in System Settings");
    NSString *action=req[@"action"];
    NSString *text=req[@"text"];
    NSString *key=req[@"key"];
    NSDictionary *keys=@{@"Enter":@36,@"Tab":@48,@"Escape":@53,@"Backspace":@51,
       @"Space":@49,@"Left":@123,@"Right":@124,@"Up":@126,@"Down":@125,
       @"Home":@115,@"End":@119,@"Delete":@117,@"PageUp":@116,@"PageDown":@121};
    BOOL click=[action isEqual:@"click"], scroll=[action isEqual:@"scroll"];
    BOOL pointer=click || scroll || [action isEqual:@"move"];
    CGDirectDisplayID display=CGMainDisplayID();
    CGSize size=pixels(display);
    CGRect bounds=CGDisplayBounds(display);
    int x=[req[@"x"] intValue],y=[req[@"y"] intValue];
    int count=[req[@"count"] intValue],amount=[req[@"amount"] intValue];
    BOOL right=[req[@"button"] isEqual:@"right"];
    NSString *prompt;
    if (pointer) {
        if (x<0 || y<0 || x>=size.width || y>=size.height) fail(@"Outside screen");
        if (click) {
            if (count<1 || count>2 || (!right && ![req[@"button"] isEqual:@"left"])) fail(@"Invalid click");
            prompt=[NSString stringWithFormat:@"%@ click x%d at (%d, %d)?",req[@"button"],count,x,y];
        } else if (scroll) {
            if (amount==0 || amount < -10 || amount>10) fail(@"Invalid scroll");
            prompt=[NSString stringWithFormat:@"Scroll %@ by %d at (%d, %d)?",amount>0?@"down":@"up",abs(amount),x,y];
        } else prompt=[NSString stringWithFormat:@"Move pointer to (%d, %d)?",x,y];
    } else if ([action isEqual:@"press"] && key && keys[key]) {
        prompt=[NSString stringWithFormat:@"Press %@?",key];
    } else if ([action isEqual:@"type_text"] && text.length>0 && text.length<=500) {
        prompt=[@"Insert this text?\n\n" stringByAppendingString:text];
    } else { fail(@"Invalid operation"); return; }

    NSString *label=pointer?@"Primary display":target.localizedName;
    approve([NSString stringWithFormat:@"Target: %@\n\n%@", label,prompt]);
    usleep(300000);
    if (NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier!=target.processIdentifier ||
        CGMainDisplayID()!=display || !CGSizeEqualToSize(pixels(display),size))
        fail(@"Window changed. Focus the target and retry.");
    CGEventFlags flags=CGEventSourceFlagsState(kCGEventSourceStateCombinedSessionState);
    if (flags & (kCGEventFlagMaskShift|kCGEventFlagMaskControl|kCGEventFlagMaskCommand|kCGEventFlagMaskAlternate))
        fail(@"Release modifier keys");
    if (pointer) {
        CGPoint pt=position(bounds,size,x,y);
        post(CGEventCreateMouseEvent(NULL,kCGEventMouseMoved,pt,kCGMouseButtonLeft));
        if (scroll) {
            CGEventRef wheel=CGEventCreateScrollWheelEvent(NULL,kCGScrollEventUnitLine,1,-amount);
            if (!wheel) fail(@"Could not create wheel event");
            CGEventSetLocation(wheel,pt);
            post(wheel);
        }
        if (click) {
            CGMouseButton button=right?kCGMouseButtonRight:kCGMouseButtonLeft;
            for (int n=1;n<=count;n++) {
                for(int down=1;down>=0;--down) {
                    CGEventType type=right?(down?kCGEventRightMouseDown:kCGEventRightMouseUp):
                                           (down?kCGEventLeftMouseDown:kCGEventLeftMouseUp);
                    CGEventRef e=CGEventCreateMouseEvent(NULL,type,pt,button);
                    if (!e) fail(@"Could not create mouse event");
                    CGEventSetIntegerValueField(e,kCGMouseEventClickState,n);
                    post(e);
                }
                if(n<count) usleep(60000);
            }
        }
    } else if ([action isEqual:@"press"]) {
        keyEvent([keys[key] unsignedShortValue],nil);
    } else {
        for(NSUInteger offset=0; offset<text.length;) {
            NSRange range=[text rangeOfComposedCharacterSequenceAtIndex:offset];
            if(range.length>32) fail(@"Unsupported character sequence");
            offset=NSMaxRange(range);
        }
        for(NSUInteger offset=0; offset<text.length;) {
            NSRange range=[text rangeOfComposedCharacterSequenceAtIndex:offset];
            keyEvent(0,[text substringWithRange:range]);
            offset=NSMaxRange(range);
        }
    }
    reply(@{@"sent":@YES,@"width":@(size.width),@"height":@(size.height)});
}

int main(int argc, const char **argv) {
    @autoreleasepool {
        if(argc==2 && !strcmp(argv[1],"--check")) {
            CGEventRef event=makeKey(0,@"\u4e2d",true);
            UniChar units[2]={0};
            UniCharCount length=0;
            CGEventKeyboardGetUnicodeString(event,2,&length,units);
            CFRelease(event);
            CGPoint p=position(CGRectMake(0,0,1440,900),CGSizeMake(2880,1800),322,224);
            if(length!=1 || units[0]!=0x4e2d || p.x!=161 || p.y!=112)
                fail(@"Core Graphics self-test failed");
            reply(@{@"platform":@"darwin",@"scan":@(units[0]),@"scale":@2});
            return 0;
        }
        NSData *line=[[NSFileHandle fileHandleWithStandardInput] readDataToEndOfFile];
        NSData *json=[[NSData alloc] initWithBase64EncodedData:line options:NSDataBase64DecodingIgnoreUnknownCharacters];
        NSDictionary *req=json?[NSJSONSerialization JSONObjectWithData:json options:0 error:nil]:nil;
        if(![req isKindOfClass:NSDictionary.class]) fail(@"Invalid request");
        NSRunningApplication *target=NSWorkspace.sharedWorkspace.frontmostApplication;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        if([req[@"action"] isEqual:@"capture"]) share(req);
        else input(req,target);
    }
    return 0;
}
