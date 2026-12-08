import { useCallback, useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

import { Scrollbar, useScrollbar } from '@/components/scrollbar';

type ThemedScrollViewProps = Omit<ScrollViewProps, 'showsVerticalScrollIndicator'> & {
  scrollbarInsetBottom?: number;
};

export function ThemedScrollView({
  children,
  style,
  scrollbarInsetBottom,
  onLayout,
  onContentSizeChange,
  onScroll,
  ...rest
}: ThemedScrollViewProps) {
  const scrollRef = useRef<ScrollViewInstance>(null);

  const scrollToOffset = useCallback((offset: number) => {
    scrollRef.current?.scrollTo({ y: offset, animated: false });
  }, []);

  const { handleLayout, handleContentSizeChange, handleScroll, scrollbarProps } = useScrollbar(
    scrollToOffset,
    scrollbarInsetBottom !== undefined ? { insetBottom: scrollbarInsetBottom } : undefined
  );

  return (
    <View style={[styles.container, style]}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onLayout={(event) => {
          handleLayout(event);
          onLayout?.(event);
        }}
        onContentSizeChange={(width, height) => {
          handleContentSizeChange(width, height);
          onContentSizeChange?.(width, height);
        }}
        onScroll={(event) => {
          handleScroll(event);
          onScroll?.(event);
        }}
        {...rest}>
        {children}
      </ScrollView>
      <Scrollbar {...scrollbarProps} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
