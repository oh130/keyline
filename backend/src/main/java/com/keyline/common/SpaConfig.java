package com.keyline.common;

import java.io.IOException;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

/**
 * React(SPA) 빌드 결과를 Spring Boot가 같이 서비스한다.
 * /orders/3 같은 프론트 라우트로 바로 접속하거나 새로고침해도 404가 나지 않도록,
 * 실제 파일이 없는 경로는 index.html을 돌려주고 라우팅은 React Router에 맡긴다.
 * /api/** 는 여기로 오지 않게 해서, 없는 API는 그대로 404가 난다.
 */
@Configuration
public class SpaConfig implements WebMvcConfigurer {

	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		registry.addResourceHandler("/**")
				.addResourceLocations("classpath:/static/")
				.resourceChain(true)
				.addResolver(new PathResourceResolver() {
					@Override
					protected Resource getResource(String resourcePath, Resource location) throws IOException {
						Resource requested = location.createRelative(resourcePath);
						if (requested.exists() && requested.isReadable()) {
							return requested;
						}
						if (resourcePath.startsWith("api/") || resourcePath.contains(".")) {
							return null;
						}
						Resource index = new ClassPathResource("/static/index.html");
						return index.exists() ? index : null;
					}
				});
	}
}
